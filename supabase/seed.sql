-- Test event: 3 teams, 10 missions. Run after the init migration.
-- After you sign in once with Clerk, make yourself the owner (replace the ID):
--   insert into public.event_hosts (event_id, user_id, role)
--   values ('00000000-0000-0000-0000-000000000001', 'user_XXXXXXXX', 'owner');

insert into public.events (id, name, join_code, status, created_by)
values ('00000000-0000-0000-0000-000000000001', 'Test Hunt', 'TEST2026', 'live', 'seed');

-- Team passwords: red-test, blue-test, green-test
insert into public.teams (event_id, name, colour, password_hash) values
  ('00000000-0000-0000-0000-000000000001', 'Red',   '#ec4647', extensions.crypt('red-test',   extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-000000000001', 'Blue',  '#257de0', extensions.crypt('blue-test',  extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-000000000001', 'Green', '#008a17', extensions.crypt('green-test', extensions.gen_salt('bf')));

insert into public.missions (event_id, title, description, type, points, capture_only, needs_approval, sort_order) values
  ('00000000-0000-0000-0000-000000000001', 'Team selfie',            'Get at least 5 teammates in one photo.',               'photo', 100, false, false, 1),
  ('00000000-0000-0000-0000-000000000001', 'Human pyramid',          'Build a (safe!) human pyramid of 3+ people.',          'photo', 300, false, true,  2),
  ('00000000-0000-0000-0000-000000000001', 'Bridge pose',            'Recreate a famous bridge with your bodies.',           'photo', 200, true,  false, 3),
  ('00000000-0000-0000-0000-000000000001', 'Something orange',       'Photograph the most orange thing you can find.',       'photo', 50,  false, false, 4),
  ('00000000-0000-0000-0000-000000000001', 'Team chant',             'Film your team chant. 20 seconds max.',                'video', 250, false, false, 5),
  ('00000000-0000-0000-0000-000000000001', 'Slow-mo high five',      'Film the most dramatic high five. 20 seconds max.',    'video', 150, true,  false, 6),
  ('00000000-0000-0000-0000-000000000001', 'Engineering explainer',  'Explain how a lever works in under 20 seconds.',       'video', 300, false, true,  7),
  ('00000000-0000-0000-0000-000000000001', 'Riddle',                 'What has keys but can''t open locks?',                  'text',  100, false, false, 8),
  ('00000000-0000-0000-0000-000000000001', 'Unit check',             'What is the SI unit of force?',                        'text',  50,  false, false, 9),
  ('00000000-0000-0000-0000-000000000001', 'Secret word',            'Find the host and ask for the secret word.',           'text',  150, false, false, 10);

insert into public.mission_answers (mission_id, answers)
select id, case title
  when 'Riddle'      then array['a piano', 'piano', 'keyboard', 'a keyboard']
  when 'Unit check'  then array['newton', 'newtons', 'n']
  when 'Secret word' then array['goose']
end
from public.missions
where event_id = '00000000-0000-0000-0000-000000000001' and type = 'text';
