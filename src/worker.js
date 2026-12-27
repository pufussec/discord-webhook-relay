const cap = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined)

const objects = v => (Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [])


const embed = e => {
  const out = {
    title: cap(e.title, 256),
    description: cap(e.description, 2000),
    color: Number.isInteger(e.color) && e.color >= 0 && e.color <= 0xffffff ? e.color : undefined,
    fields: objects(e.fields).slice(0, 25).map(f => ({
      name: cap(f.name, 256) || "-",
      value: cap(f.value, 1024) || "-",
      inline: f.inline === true
    }))
  }

  const foot = cap(e.footer?.text, 256)
  if (foot) out.footer = { text: foot }

  return out.title || out.description || out.fields.length ? out : null
}



export const clean = body => {
  const content = cap(body?.content, 2000)
  const embeds = objects(body?.embeds).slice(0, 3).map(embed).filter(Boolean)

  if (!content?.trim() && !embeds.length) return null
  return { content, embeds, allowed_mentions: { parse: [] } }
}


const read = async req => {
  const reader = req.body?.getReader()
  if (!reader) return ""

  const text = new TextDecoder()
  let out = ""
  let size = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) return out + text.decode()

    size += value.length
    if (size > 16384) {
      await reader.cancel()
      return null
    }
    out += text.decode(value, { stream: true })
  }
}


const answer = (status, head) => new Response(null, { status, headers: head })



export default {
  async fetch(req, env) {
    const name = new URL(req.url).pathname.slice(1)
    const hook = /^[a-z0-9_]{1,32}$/.test(name) && env[`HOOK_${name.toUpperCase()}`]

    if (!hook) return answer(404)
    if (req.method !== "POST") return answer(405, { Allow: "POST" })


    const ip = req.headers.get("CF-Connecting-IP") ?? "none"
    const { success } = await env.LIMIT.limit({ key: ip })
    if (!success) return answer(429, { "Retry-After": "60" })


    const raw = await read(req)
    if (raw === null) return answer(413)

    let body
    try {
      body = clean(JSON.parse(raw))
    } catch {
      return answer(400)
    }
    if (!body) return answer(400)


    try {
      const res = await fetch(hook.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000)
      })

      if (res.status === 429) return answer(429, { "Retry-After": res.headers.get("Retry-After") ?? "5" })
      return answer(res.ok ? 204 : 502)
    } catch {
      return answer(502)
    }
  }
}
