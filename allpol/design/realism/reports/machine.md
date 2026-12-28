# The build machine, for planning

- Four processors and 15 GB of memory are shared by every builder. Three chains will run side by side in separate checkouts
  that already exist, each with the project's tooling installed (`npm ci` done at each root, so `sharp` and `wrangler` are present):
  `/home/user/whip-realism` (branch realism), `/home/user/whip-visual-b` (branch realism-b), `/home/user/whip-art` (branch realism-art),
  `/home/user/whip-audio` (branch realism-audio). All push only with `git push origin HEAD:realism` after `git pull --rebase origin realism`.
- One test suite at a time on the whole machine: every engine, browser or server suite is run through
  `/home/user/realism-work/bin/with-test-lock <command>`. Overlapping suites have given false contrast and timing failures before.
  The engine suite takes about 7 minutes and the browser suite about 12, so the pair is a scarce resource: a batch that changes game
  code runs both once before its push (and single test files while working); a batch that only adds pictures, sounds or tools runs
  the tests that cover them (`npm run test:art`, `tests/audio`) plus one browser smoke test.
- One heavy render or generation job at a time, at low priority: `/home/user/realism-work/bin/with-render-lock <command>`
  (Blender, the local image model, long audio renders).
- Wikimedia allows this shared address about ten requests a minute. Every script that talks to it runs through
  `/home/user/realism-work/bin/with-commons-lock <command>` and waits at least seven seconds between requests. No contact address
  is sent: the owner has not offered one.
- github.com downloads outside the project's own repository are refused from this machine. Hugging Face, archive.org, the Library of
  Congress and Wikimedia are reachable.
- Two visual checkouts exist so that, after the foundation batches, two visual builders can work side by side on screens that do
  not share files. The plan should say which visual batches can run in parallel (lane A and lane B) and which must be alone.
