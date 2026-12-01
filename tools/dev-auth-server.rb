# Local stand-in for the sign-in server, for trying email login before setting up Supabase.
# Run: ruby tools/dev-auth-server.rb   The code is printed here instead of emailed.
# Testing only: it keeps everything in memory and checks nothing else.
require 'webrick'; require 'json'; require 'securerandom'
CODES = {}; TOKENS = {}; REFRESH = {}; SETTINGS = {}
s = WEBrick::HTTPServer.new(BindAddress: '127.0.0.1', Port: 54321, AccessLog: [], Logger: WEBrick::Log.new(File::NULL))
issue = ->(email) { a, r = SecureRandom.hex(16), SecureRandom.hex(16); TOKENS[a] = email; REFRESH[r] = email
  { access_token: a, refresh_token: r, expires_in: 3600, user: { id: email, email: email } } }
h = lambda do |req, res, &blk|
  res['Access-Control-Allow-Origin'] = '*'; res['Access-Control-Allow-Headers'] = '*, authorization'; res['Access-Control-Allow-Methods'] = '*'
  res['Content-Type'] = 'application/json'
  next res.status = 204 if req.request_method == 'OPTIONS'
  body = req.body.to_s.empty? ? {} : JSON.parse(req.body)
  who = TOKENS[req['authorization'].to_s.sub('Bearer ', '')]
  code, out = case req.path
  when '/auth/v1/otp' then c = format('%06d', SecureRandom.random_number(10**6)); CODES[body['email']] = c; puts "Code for #{body['email']}: #{c}"; $stdout.flush; [200, {}]
  when '/auth/v1/verify' then c = CODES[body['email']]; c && c == body['token'] ? (CODES.delete(body['email']); [200, issue.(body['email'])]) : [403, { msg: 'Token has expired or is invalid' }]
  when '/auth/v1/token' then (e = REFRESH.delete(body['refresh_token'])) ? [200, issue.(e)] : [400, { msg: 'Invalid refresh token' }]
  when '/auth/v1/logout' then [204, nil]
  when '/rest/v1/user_settings'
    if !who then [401, {}]
    elsif req.request_method == 'GET' then [200, SETTINGS[who] ? [{ data: SETTINGS[who] }] : []]
    else SETTINGS[who] = body['data']; [201, nil] end
  when '/rest/v1/rpc/delete_account' then who ? (SETTINGS.delete(who); TOKENS.delete_if { |_, v| v == who }; [204, nil]) : [401, {}]
  else [404, {}] end
  res.status = code; res.body = out ? out.to_json : ''
end
s.mount_proc('/') { |q, r| h.(q, r) }
# WEBrick needs explicit handlers for methods such as OPTIONS.
class WEBrick::HTTPServlet::ProcHandler; alias do_OPTIONS do_GET; end
trap('INT') { s.shutdown }
puts 'Sign-in test server: http://127.0.0.1:54321'; $stdout.flush
s.start
