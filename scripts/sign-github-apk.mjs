// يفك نسخة أندرويد اللي بنتها GitHub (مشفّرة، android.yml) ويوقّعها بمفتاح الإصدار الحقيقي هنا (المفتاح ما يطلع من السيرفر).
//   node scripts/sign-github-apk.mjs <ملف .apk.enc> <ملف .sha256> <الناتج.apk>
// خفيف: فك تشفير + apksigner، بدون Gradle. المفتاح من ~/work/.secrets/istabli/keystore.env، ومفتاح التشفير من artifact.key.
import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { parseEnv } from "./live-config.mjs";

const [enc, shaFile, out] = process.argv.slice(2);
const fail = (t) => { console.error(`✗ ${t}`); process.exit(1); };
if (!enc || !shaFile || !out) fail("الاستخدام: node scripts/sign-github-apk.mjs <.apk.enc> <.sha256> <الناتج.apk>");
// مجلد الأسرار: ISTABLI_SECRETS_DIR لو محدد (نسخة الأسرار على السيرفر)، وإلا المكان الافتراضي.
const secrets = process.env.ISTABLI_SECRETS_DIR || join(homedir(), "work/.secrets/istabli");
const keyFile = join(secrets, "artifact.key");
const ks = parseEnv(readFileSync(join(secrets, "keystore.env"), "utf8"));
for (const k of ["ISTABLI_KEYSTORE", "ISTABLI_KEYSTORE_PASSWORD", "ISTABLI_KEY_ALIAS"]) if (!ks[k]) fail(`ناقص ${k}`);
// ملف المفتاح بنفس اسمه داخل مجلد الأسرار لو المسار المكتوب ما هو موجود (نُقلت الأسرار لمجلد ثاني).
if (!existsSync(ks.ISTABLI_KEYSTORE)) ks.ISTABLI_KEYSTORE = join(secrets, ks.ISTABLI_KEYSTORE.split(/[\\/]/).pop());
if (!existsSync(ks.ISTABLI_KEYSTORE)) fail("ملف مفتاح التوقيع غير موجود");
const jdk = [process.env.JAVA_HOME_21_X64, join(homedir(), ".local/jdks/jdk21")].find((p) => p && existsSync(join(p, "bin/java")));
const bt = join(homedir(), ".local/android-sdk/build-tools/36.0.0");
if (!jdk || !existsSync(join(bt, "apksigner"))) fail("ناقص Java 21 أو apksigner");
const env = { ...process.env, JAVA_HOME: jdk, PATH: `${join(jdk, "bin")}:${process.env.PATH}`, ARTIFACT_KEY: readFileSync(keyFile, "utf8").trim(), KS_PASS: ks.ISTABLI_KEYSTORE_PASSWORD };
const tmp = `${out}.unsigned`;
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { env, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status !== 0) { rmSync(tmp, { force: true }); fail(`فشل: ${cmd.split("/").at(-1)}`); }
};
// ملف ينتهي بـ.apk جاء من لابتوب البناء مباشرة عبر SSH بلا تشفير؛ والبصمة تُطابَق في الحالتين.
if (enc.endsWith(".apk")) copyFileSync(enc, tmp);
else run("openssl", ["enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-pass", "env:ARTIFACT_KEY", "-in", enc, "-out", tmp]);
const want = readFileSync(shaFile, "utf8").trim();
const got = createHash("sha256").update(readFileSync(tmp)).digest("hex");
if (got !== want) { rmSync(tmp, { force: true }); fail("البصمة ما تطابق اللي طلع من البناء"); }
// كلمة السر من البيئة (env:)، ما تنكتب في سطر الأوامر
run(join(bt, "apksigner"), ["sign", "--ks", ks.ISTABLI_KEYSTORE, "--ks-key-alias", ks.ISTABLI_KEY_ALIAS, "--ks-pass", "env:KS_PASS", "--key-pass", "env:KS_PASS", "--out", out, tmp]);
rmSync(tmp, { force: true });
rmSync(`${out}.idsig`, { force: true });
run(join(bt, "apksigner"), ["verify", "--print-certs", out]);
console.log(`✓ ${out}`);
