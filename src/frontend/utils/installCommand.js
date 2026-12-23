const AGENT_INSTALL_SCRIPT = '/ningzhi-q/cfsm-agent/main/install.sh'

export function buildGhRawUrl(proxy, path) {
  const base = 'https://raw.githubusercontent.com'
  const cleanProxy = String(proxy || '').trim().replace(/\/$/, '')
  return cleanProxy ? `${cleanProxy}/${base}${path}` : `${base}${path}`
}

export function quotePosixShellArg(value) {
  return `'${String(value).replaceAll("'", `"'"'`)}'`
}

export function buildLinuxGoInstallCommand({
  serverId,
  secret,
  workerUrl,
  autoUpdate = true,
  userAgent = '',
  proxy = '',
  version = ''
}) {
  const cleanProxy = String(proxy || '').trim()
  const cleanVersion = String(version || '').trim()
  const params = ['install']
  if (cleanProxy) params.push(`--install-ghproxy=${quotePosixShellArg(cleanProxy)}`)
  if (cleanVersion) params.push(`--install-version=${quotePosixShellArg(cleanVersion)}`)
  params.push(
    `-id=${quotePosixShellArg(serverId)}`,
    `-secret=${quotePosixShellArg(secret)}`,
    `-url=${quotePosixShellArg(workerUrl)}`,
    `-auto_update=${autoUpdate ? 1 : 0}`
  )
  const cleanUserAgent = String(userAgent || '').trim()
  if (cleanUserAgent) params.push(`-ua=${quotePosixShellArg(cleanUserAgent)}`)

  const installScript = buildGhRawUrl(cleanProxy, AGENT_INSTALL_SCRIPT)
  return `curl -fsSL ${quotePosixShellArg(installScript)} | sh -s -- ${params.join(' ')}`
}
