function parseAgentVersion(value) {
  const match = String(value || '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/i)
  if (!match) return null
  return [Number(match[1]), Number(match[2] || 0), Number(match[3] || 0)]
}

export function isAgentVersionCurrentOrNewer(current, latest) {
  const currentParts = parseAgentVersion(current)
  const latestParts = parseAgentVersion(latest)
  if (!currentParts || !latestParts) return String(current || '').trim() === String(latest || '').trim()
  for (let index = 0; index < currentParts.length; index += 1) {
    if (currentParts[index] !== latestParts[index]) return currentParts[index] > latestParts[index]
  }
  return true
}
