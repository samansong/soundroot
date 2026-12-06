// Re-generates tagged previews. By default only for beats whose "preview" is the untagged master (MP3 uploads
// made before FFmpeg support) or whose processing failed. --all re-processes every beat with audio.
// The running app's worker picks the jobs up within a second or two.
//   node scripts/reprocess-previews.ts [--all]
import { all, db } from "../src/server/db.ts";
import { enqueue } from "../src/server/queue.ts";

const everything = process.argv.includes("--all");
const beats = all(
  everything
    ? "SELECT id, title, master_asset_id FROM beats WHERE master_asset_id IS NOT NULL"
    : "SELECT id, title, master_asset_id FROM beats WHERE master_asset_id IS NOT NULL AND (preview_asset_id IS NULL OR preview_asset_id = master_asset_id OR processing_status = 'failed')",
);
for (const b of beats) {
  enqueue("process_beat_audio", { beatId: b.id, assetId: b.master_asset_id });
  console.log(`queued  ${b.title}`);
}
console.log(`${beats.length} beat(s) queued for preview processing.`);
db().close();
