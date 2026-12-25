import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { build, context } from "esbuild"
import { zipSync } from "fflate"

const output = "build/chrome-mv3-prod"
const pkg = JSON.parse(await readFile("package.json", "utf8"))
const manifest = {
  manifest_version: 3,
  name: pkg.displayName,
  version: pkg.version,
  description: pkg.description,
  author: pkg.author,
  icons: { 128: "icon.png" },
  action: { default_icon: "icon.png" },
  ...pkg.manifest
}

await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
await copyFile("assets/icon.png", `${output}/icon.png`)
await writeFile(`${output}/manifest.json`, JSON.stringify(manifest, null, 2))

const options = {
  entryPoints: ["lib/install.ts"],
  outfile: `${output}/privacy.js`,
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "chrome111",
  minify: true
}

if (process.argv.includes("--watch")) {
  const watcher = await context(options)
  await watcher.watch()
} else {
  await build(options)
  if (process.argv.includes("--package")) {
    const files = Object.fromEntries(
      await Promise.all(
        ["manifest.json", "privacy.js", "icon.png"].map(async (name) => [
          name,
          await readFile(`${output}/${name}`)
        ])
      )
    )
    await writeFile("build/chrome-mv3-prod.zip", zipSync(files))
  }
}
