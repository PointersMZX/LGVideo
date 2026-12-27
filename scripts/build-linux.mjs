// Linux 桌面包手动组装（对齐 Pointers-BOX build-linux-mac.mjs 的做法）：
// electron-builder 的 Linux 工具链在 Windows 上下载会被网络卡死，改为
//   npmmirror 拉 electron 官方 dist zip → 解压 → resources/app.asar（desktop/** 去 userData）
//   + extraResources（icons/tray.png）→ GNU tar -J --mode=755 打 tar.xz。
// 产物：release/LGVideo_v<版本>_linux-x64.tar.xz
// electron dist 版本从 node_modules/electron/package.json 读取（与 build-win 的 win-64 对齐）。
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync, cpSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = pkg.version
const electronVersion = JSON.parse(readFileSync(join(root, 'node_modules', 'electron', 'package.json'), 'utf8')).version
const outDir = join(root, 'release', 'v' + version)
const tmpBase = join(root, '.build-tmp-linux')
const sevenZip = 'D:\\7-Zip\\7z.exe'
const mirrorBase = 'https://npmmirror.com/mirrors/electron'

function run(cmd, args, opts = {}) {
  console.log(`[build-linux] ${cmd} ${args.join(' ')}`)
  return execFileSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', ...opts })
}

function download(url, dest) {
  console.log(`[build-linux] 下载 ${url}`)
  execFileSync('powershell', ['-NoProfile', '-Command',
    `[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '${url}' -OutFile '${dest}' -UseBasicParsing`],
    { stdio: 'inherit', shell: false })
}

function extract(zip, dest) {
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(dest, { recursive: true })
  execFileSync(sevenZip, ['x', zip, `-o${dest}`, '-y'], { stdio: 'pipe' })
}

function findGnuTar() {
  const candidates = [
    'D:\\Git\\usr\\bin\\tar.exe',
    'C:\\Program Files\\Git\\usr\\bin\\tar.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\tar.exe'
  ]
  for (const c of candidates) if (existsSync(c)) return c
  return 'tar'
}

/** 组装 resources：app.asar（desktop/** 去 userData）+ icons/tray.png */
function assembleResources(destResources) {
  const asarSrc = join(destResources, 'app-src')
  mkdirSync(asarSrc, { recursive: true })
  for (const f of readdirSync(join(root, 'desktop'))) {
    if (f === 'userData') continue // dev 期运行时数据，严禁进包
    cpSync(join(root, 'desktop', f), join(asarSrc, f), { recursive: true })
  }
  // extraResources（electron-builder.yml：build/tray.png → icons/tray.png）
  mkdirSync(join(destResources, 'icons'), { recursive: true })
  copyFileSync(join(root, 'build', 'tray.png'), join(destResources, 'icons', 'tray.png'))

  const asarJs = join(root, 'node_modules', '@electron', 'asar', 'bin', 'asar.js')
  if (!existsSync(asarJs)) throw new Error('未找到 @electron/asar（先 npm install）')
  run(process.execPath, [asarJs, 'pack', asarSrc, join(destResources, 'app.asar')])
  rmSync(asarSrc, { recursive: true, force: true })
}

mkdirSync(tmpBase, { recursive: true })
mkdirSync(outDir, { recursive: true })

const zipName = `electron-v${electronVersion}-linux-x64.zip`
const zipPath = join(tmpBase, zipName)
if (!existsSync(zipPath)) {
  // 优先复用 electron 官方下载缓存（%LOCALAPPDATA%/electron/Cache/<hash>/），没有再走镜像下载
  const cacheRoot = join(process.env.LOCALAPPDATA ?? '', 'electron', 'Cache')
  let cached = ''
  if (existsSync(cacheRoot)) {
    // electron 缓存布局：Cache/<hash>/xxx.zip（旧）或 Cache/xxx.zip（直接放根）
    const candidates = [join(cacheRoot, zipName)]
    for (const d of readdirSync(cacheRoot)) candidates.push(join(cacheRoot, d, zipName))
    for (const p of candidates) {
      if (existsSync(p) && statSync(p).size > 50 * 1024 * 1024) { cached = p; break }
    }
  }
  if (cached) {
    console.log(`[build-linux] 复用 electron 缓存 ${cached}`)
    copyFileSync(cached, zipPath)
  } else {
    download(`${mirrorBase}/v${electronVersion}/${zipName}`, zipPath)
  }
}

const extractDir = join(tmpBase, 'linux-x64')
extract(zipPath, extractDir)
assembleResources(join(extractDir, 'resources'))

// electron-builder 会按 productName 重命名主程序；这里同样改成小写可执行名
if (existsSync(join(extractDir, 'electron'))) {
  rmSync(join(extractDir, 'lgvideo'), { force: true })
  copyFileSync(join(extractDir, 'electron'), join(extractDir, 'lgvideo'))
  rmSync(join(extractDir, 'electron'))
}

// GNU tar -J：强制 Unix 可执行位（7z 不保留，解到 Linux 主程序会无法执行）；
// -f 用相对路径（GNU tar 会把带盘符冒号的路径误判为远程主机）
const outName = `LGVideo_v${version}_linux-x64.tar.xz`
const xzDir = 'D:\\Git\\mingw64\\bin'
run(findGnuTar(), ['-Jcf', `release/v${version}/${outName}`, '--mode=755', '--owner=0', '--group=0', '-C', extractDir.replace(/\\/g, '/'), '.'], {
  cwd: root,
  env: { ...process.env, PATH: `${xzDir};${process.env.PATH ?? ''}` }
})
console.log(`[build-linux] ${outName}: ${statSync(join(outDir, outName)).size} bytes`)
rmSync(tmpBase, { recursive: true, force: true })
console.log(`[build-linux] 全部完成 → release/v${version}/${outName}`)
