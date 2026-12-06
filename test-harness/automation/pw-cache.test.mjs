import { createPwCache } from "../../src/pw-cache.js";

let t = 0;
const c = createPwCache(() => t);
const results = [];
const ok = (name, cond) => {
  results.push(cond);
  console.log(`${cond ? "PASS" : "FAIL"} ${name}`);
};

const gh = { username: "me@x.com", password: "a", sites: ["github.com", "www.github.com"] };
c.set("github.com", gh);
ok("hit on the host it was read for", c.get("github.com", "me@x.com") === gh);
ok("hit on another site apple matched to the login", c.get("www.github.com", "ME@x.com") === gh);
ok("miss on a host apple did not vouch for", c.get("evil.com", "me@x.com") === null);

const gl = { username: "me@x.com", password: "b", sites: ["gitlab.com"] };
c.set("gitlab.com", gl);
ok("same email on another site keeps both entries", c.get("github.com", "me@x.com") === gh && c.get("gitlab.com", "me@x.com") === gl);

const gh2 = { username: "me@x.com", password: "c", sites: ["github.com"] };
c.set("github.com", gh2);
ok("a fresh read replaces the old password", c.get("www.github.com", "me@x.com") === null && c.get("github.com", "me@x.com") === gh2);

t += 2 * 60_000 + 1;
ok("expires after the default 2 minutes", c.get("github.com", "me@x.com") === null);

c.setTtl(Infinity);
c.set("github.com", gh);
t += 10 * 60 * 60_000;
ok("until-quit setting never expires", c.get("github.com", "me@x.com") === gh);

c.clear();
ok("clear drops everything", c.get("github.com", "me@x.com") === null);

const failed = results.filter((r) => !r).length;
console.log(`\n==== ${results.length - failed}/${results.length} PASS ====`);
process.exit(failed ? 1 : 0);
