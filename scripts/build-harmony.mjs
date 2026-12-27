// 鸿蒙 HAP 构建（ArkWeb 壳 + 打包进 rawfile 的静态前端；命令行 hvigor，无 IDE GUI）。
// 前置：DevEco Studio（默认 D:\DevEco Studio，可用 DEVECO_HOME 覆盖）。
// 签名：DevEco「自动签名」会写到 harmony/.sign/sign-config.json5（新版）或
//       harmony/build-profile.json5 的 app.signingConfigs（旧版）；两处都看。
//       未配置签名 → 产物为 unsigned HAP（bundleName 不同不能复用其他应用的签名材料）。
// 产物：release/LGVideo_v<版本>_harmony-phone-{signed|unsigned}.hap
//       release/LGVideo_v<版本>_harmony-pc-{signed|unsigned}.hap
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const ideHome = process.env.DEVECO_HOME ?? 'D:\\DevEco Studio'
const nodeExe = join(ideHome, 'tools', 'node', 'node.exe')
const hvigorwJs = join(ideHome, 'tools', 'hvigor', 'bin', 'hvigorw.js')
const sdkHome = join(ideHome, 'sdk')
const harmonyDir = join(root, 'harmony')
const desktopDir = join(root, 'desktop')

function fail(msg) {
  console.error(`[build-harmony] ${msg}`)
  process.exit(1)
}

if (!existsSync(nodeExe) || !existsSync(hvigorwJs)) {
  fail(`未找到 DevEco 工具链：${ideHome}（可用 DEVECO_HOME 环境变量指定安装目录）`)
}

// 0. 版本号同步：AppScope/app.json5 + 两个 Index.ets 的注入版本串
{
  const appJson = join(harmonyDir, 'AppScope', 'app.json5')
  let s = readFileSync(appJson, 'utf8')
  s = s.replace(/"versionName":\s*"[^"]*"/, `"versionName": "${version}"`)
  s = s.replace(/"versionCode":\s*\d+/, '"versionCode": 1201000')
  writeFileSync(appJson, s)
  for (const f of ['entry', 'entry-pc']) {
    const p = join(harmonyDir, f, 'src', 'main', 'ets', 'pages', 'Index.ets')
    let t = readFileSync(p, 'utf8')
    t = t.replace(/const LGV_VERSION = '[^']*'/, `const LGV_VERSION = '${version}'`)
    writeFileSync(p, t)
  }
}

// 1. 静态前端 → 两个模块的 rawfile/www（整目录同步；手机/PC 双包各带一份）
const wwwDirs = [
  join(harmonyDir, 'entry', 'src', 'main', 'resources', 'rawfile', 'www'),
  join(harmonyDir, 'entry-pc', 'src', 'main', 'resources', 'rawfile', 'www'),
]
for (const www of wwwDirs) {
  rmSync(www, { force: true, recursive: true })
  mkdirSync(www, { recursive: true })
  for (const f of ['index.html', 'player-window.html', 'assets']) {
    const src = join(desktopDir, f)
    if (!existsSync(src)) fail(`desktop/${f} 不存在`)
    cpSync(src, join(www, f), { recursive: true })
  }
}
console.log('[build-harmony] 静态前端已同步 → entry + entry-pc 的 rawfile/www')

// 是否配置了签名：DevEco 26 写 harmony/.sign/sign-config.json5，旧版写 build-profile.json5
function hasSigningConfig() {
  const listOf = (file, pick) => {
    try { return pick(JSON.parse(readFileSync(file, 'utf8'))) } catch { return null }
  }
  const a = listOf(join(harmonyDir, '.sign', 'sign-config.json5'), (j) => j?.signingConfigs)
  if (Array.isArray(a) && a.length > 0) return true
  const b = listOf(join(harmonyDir, 'build-profile.json5'), (j) => j?.app?.signingConfigs)
  return Array.isArray(b) && b.length > 0
}

// 2. hvigor 构建（内嵌 node + wrapper；PATH 补 System32 供 es2abc spawn cmd.exe）
const env = {
  ...process.env,
  DEVECO_SDK_HOME: sdkHome,
  PATH: `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32;${process.env.PATH ?? ''}`
}
const outDir = join(root, 'release', 'v' + version)
mkdirSync(outDir, { recursive: true })
for (const old of ['signed', 'unsigned']) {
  rmSync(join(outDir, `LGVideo_v${version}_harmony-${old}.hap`), { force: true })
}

const products = [
  // 手机/平板：entry 模块 + default product（hvigor 要求 default product 存在）
  { product: 'default', target: 'default', moduleDir: 'entry', moduleName: 'entry', suffix: 'phone' },
  // 鸿蒙 PC（2in1）：entry-pc 模块 + pc product（模块 target 名须与 entry 的 default 区分）
  { product: 'pc', target: 'pc', moduleDir: 'entry-pc', moduleName: 'entrypc', suffix: 'pc' }
]

for (const { product, target, moduleDir, moduleName, suffix } of products) {
  console.log(`[build-harmony] hvigor 构建中 product=${product}（SDK=${sdkHome}）…`)
  execFileSync(nodeExe, [
    hvigorwJs,
    '--mode', 'module',
    '-p', `module=${moduleName}@${target}`,
    '-p', `product=${product}`,
    '-p', 'buildMode=release',
    'assembleHap',
    '--no-daemon'
  ], { cwd: harmonyDir, env, stdio: 'inherit' })

  // 3. 产物 → release/（签名版优先）
  const outputs = join(harmonyDir, moduleDir, 'build', target, 'outputs', target)
  let hapSrc = join(outputs, `${moduleName}-${target}-signed.hap`)
  if (!existsSync(hapSrc)) hapSrc = join(outputs, `${moduleName}-${target}-unsigned.hap`)
  if (!existsSync(hapSrc)) {
    const walk = (dir) => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, f.name)
        if (f.isDirectory()) { const r = walk(p); if (r) return r }
        else if (f.name.endsWith('.hap')) return p
      }
      return null
    }
    hapSrc = walk(join(harmonyDir, moduleDir, 'build')) ?? ''
  }
  if (!hapSrc || !existsSync(hapSrc)) fail(`product=${product} 未找到构建产物 hap`)
  // hvigor 产物文件名恒为 *-signed.hap（即使跳过签名），以签名配置为准
  const isSigned = hasSigningConfig() && hapSrc.includes('signed')
  if (!isSigned) {
    console.warn('[build-harmony] 注意：未配置 signingConfigs，产物是未签名 HAP（文件名带 -unsigned）')
  }
  const tag = isSigned ? 'signed' : 'unsigned'
  const outPath = join(outDir, `LGVideo_v${version}_harmony-${suffix}-${tag}.hap`)
  rmSync(join(outDir, `LGVideo_v${version}_harmony-${suffix}-signed.hap`), { force: true })
  rmSync(join(outDir, `LGVideo_v${version}_harmony-${suffix}-unsigned.hap`), { force: true })
  cpSync(hapSrc, outPath)
  const mb = Math.round((statSync(outPath).size / 1024 / 1024) * 10) / 10
  console.log(`[build-harmony] 完成 → release/v${version}/LGVideo_v${version}_harmony-${suffix}-${tag}.hap（${mb} MB）`)
}
