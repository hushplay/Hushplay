# Safety checks, run on every change: ruby tools/check.rb
require 'json'
root = File.expand_path('../extension', __dir__); bad = []
m = JSON.parse(File.read("#{root}/manifest.json", encoding: 'utf-8'))
bad << 'New permission: review it' unless (m['permissions'] - %w[storage alarms declarativeNetRequest scripting activeTab]).empty?
bad << 'New host permission: review it' unless (m['host_permissions'] - %w[*://*.youtube.com/* *://*.youtube-nocookie.com/*]).empty?
bad << 'CSP missing or weakened' unless m.dig('content_security_policy', 'extension_pages').to_s.include?("default-src 'none'; script-src 'self';")
Dir["#{root}/**/*.{js,html}"].each do |f|
  s = File.read(f, encoding: 'utf-8'); n = f.sub(root, '')
  { 'eval' => /\beval\s*\(/, 'new Function' => /new Function\b/, 'remote script' => /<script[^>]+src=["']https?:/, 'remote import' => /import\s*\(?\s*["']https?:/, 'document.write' => /document\.write/ }.each { |k, re| bad << "#{n}: #{k}" if s =~ re }
end
cfg = File.read("#{root}/config.js", encoding: 'utf-8')
bad << 'config.js contains keys: keep them out of the repo' if cfg =~ /supabase(Url|AnonKey): '[^']/
en, bn = %w[en bn].map { |l| JSON.parse(File.read("#{root}/_locales/#{l}/messages.json", encoding: 'utf-8')).keys.sort }
bad << "Translation keys differ: #{(en | bn) - (en & bn)}" if en != bn
Dir["#{root}/rules/*.json"].each { |f| JSON.parse(File.read(f)) }
puts bad.empty? ? 'All checks passed' : bad; exit bad.empty?
