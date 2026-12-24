# Орнату
1. Supabase → SQL Editor: schema.sql іске қосыңыз.
2. Authentication → Sign In / Providers: "Allow new users to sign up" өшіріңіз (кіру тек Steam арқылы).
3. Edge Function:
   supabase link --project-ref <ref>
   supabase secrets set SITE_URL=https://сіздің-сайт/index.html
   supabase functions deploy steam-login --no-verify-jwt
4. index.html ішіне URL мен anon key жазып, GitHub Pages-ке салыңыз.
5. VPS (Linux, Docker, әр серверге шамамен 60 ГБ бос диск):
   TCP/UDP 27015, 27025... порттарын ашыңыз.
   GSLT токендерін алыңыз (App ID 730): https://steamcommunity.com/dev/managegameservers
   pip install supabase
   export SUPABASE_URL=... SUPABASE_SERVICE_KEY=... PUBLIC_IP=... GSLT_TOKENS=токен1,токен2
   python3 agent/agent.py

service_role кілтін тек VPS-те сақтаңыз, сайтқа да, GitHub-қа да салмаңыз.
Алғашқы іске қосуда сервер ойын файлдарын жүктейді, сондықтан ұзақ күтеді.

## Steam профилі мен рейтинг
supabase secrets set STEAM_API_KEY=... FACEIT_API_KEY=...
Steam кілті: https://steamcommunity.com/dev/apikey
FACEIT кілті: https://developers.faceit.com
