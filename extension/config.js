// The only file you need to edit before publishing. See README.md, "Turn on email login".
export const CONFIG = {
  // Supabase project URL and its public "anon" / publishable key.
  // The anon key is meant to be public. Never put the service_role key here.
  supabaseUrl: '',
  supabaseAnonKey: '',

  // Set to true once an email sender is set up in Supabase and its emails contain {{ .Token }}.
  // Until then the sign-in form is hidden, because people would get a link that doesn't work.
  emailCodesReady: false,

  // true  = people must sign in before blocking starts (once the two values above are set)
  // false = signing in is optional and only adds settings sync
  requireLogin: false,

  // Optional: your own JSON file with YouTube filter updates (see backend/filters.example.json).
  filterUrl: '',

  // Daily ad, tracker and malware domain list (MIT licensed).
  domainListUrl: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts',
};
export const loginConfigured = Boolean(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey && CONFIG.emailCodesReady);
