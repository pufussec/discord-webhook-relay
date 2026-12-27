import { afterEach, test } from "node:test"
import assert from "node:assert/strict"
import worker, { clean } from "../src/worker.js"


const real = globalThis.fetch
let sent = []

afterEach(() => {
  globalThis.fetch = real
  sent = []
})


const discord = (status = 204, headers) => {
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) })
    return new Response(null, { status, headers })
  }
}


const env = (success = true) => ({ HOOK_LOGS: "https://discord.test/hook\n", LIMIT: { limit: async () => ({ success }) } })

const post = (body, path = "/logs", e = env()) =>
  worker.fetch(new Request(`https://relay.test${path}`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), e)



test("passes a message on, without pings", async () => {
  discord()
  const res = await post({ content: "@everyone hi", username: "Admin", avatar_url: "x", allowed_mentions: { parse: ["everyone"] } })

  assert.equal(res.status, 204)
  assert.deepEqual(sent, [{ url: "https://discord.test/hook", body: { content: "@everyone hi", embeds: [], allowed_mentions: { parse: [] } } }])
})


test("keeps only the safe part of an embed", () => {
  const [e] = clean({ embeds: [{ title: "t", url: "https://bad.test", image: { url: "x" }, color: -1, fields: [{ name: "a", value: "", inline: 1 }, null], footer: { text: "f", icon_url: "x" } }] }).embeds

  assert.deepEqual(JSON.parse(JSON.stringify(e)), { title: "t", fields: [{ name: "a", value: "-", inline: false }], footer: { text: "f" } })
})


test("cuts long text and extra embeds", () => {
  const out = clean({ content: "a".repeat(5000), embeds: Array(9).fill({ title: "t" }) })

  assert.equal(out.content.length, 2000)
  assert.equal(out.embeds.length, 3)
})


test("refuses what it can't send", async () => {
  discord()

  for (const body of ["", "{", "null", "5", "[]", {}, { content: "  " }, { content: 5 }, { embeds: [{}] }, { embeds: "x" }]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body))
  }
  assert.equal((await post({ content: "a".repeat(20000) })).status, 413)
  assert.equal(sent.length, 0)
})


test("unknown names and other methods", async () => {
  discord()

  for (const path of ["/", "/other", "/LOGS", "/logs/x", "/../logs2"]) assert.equal((await post({ content: "a" }, path)).status, 404, path)
  assert.equal((await worker.fetch(new Request("https://relay.test/logs"), env())).status, 405)
})


test("limits", async () => {
  discord()
  assert.equal((await post({ content: "a" }, "/logs", env(false))).status, 429)
  assert.equal(sent.length, 0)

  discord(429, { "Retry-After": "3" })
  const res = await post({ content: "a" })
  assert.deepEqual([res.status, res.headers.get("Retry-After")], [429, "3"])
})


test("never shows the address when Discord fails", async () => {
  discord(404)
  assert.equal((await post({ content: "a" })).status, 502)

  globalThis.fetch = async url => { throw new Error(url) }
  const res = await post({ content: "a" })
  assert.deepEqual([res.status, await res.text()], [502, ""])
})
