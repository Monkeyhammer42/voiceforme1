import "dotenv/config";

const base = process.env.SMOKE_BASE || "http://localhost:3001";

async function run() {
  const health = await fetch(`${base}/api/health`);
  if (!health.ok) throw new Error(`health ${health.status}`);
  const h = await health.json();
  console.log("health:", h);

  const issues = await fetch(`${base}/api/issues?status=live&limit=5`);
  if (!issues.ok) throw new Error(`issues ${issues.status}`);
  const iss = await issues.json();
  console.log("issues count:", iss.data?.length ?? 0);

  if (iss.data?.[0]?.slug) {
    const slug = iss.data[0].slug as string;
    const detail = await fetch(`${base}/api/issues/${slug}`);
    if (!detail.ok) throw new Error(`issue detail ${detail.status}`);
    const d = await detail.json();
    console.log("first issue title:", d.data?.title);
  }

  console.log("smoke OK");
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
