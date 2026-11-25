import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const privateMarkers = /sb_secret_[A-Za-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|SUPABASE_SERVICE_ROLE_KEY|LISTO360_PASSWORD|SYNC_CRON_SECRET|PREDICTIONS_IMPORT_KEY/;
async function checkDirectory(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await checkDirectory(path);
    } else if (entry.name.endsWith(".map") ||
      privateMarkers.test(await readFile(path, "utf8"))) {
      throw new Error("Verificar artefato público: " + path);
    }
  }
}
await checkDirectory(".output/public");
