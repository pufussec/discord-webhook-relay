# discord-webhook-relay

Keeps your Discord webhook out of your script. A small Cloudflare Worker that receives messages from Roblox, FiveM or any Lua script and passes them on.

```
your script  ->  this worker  ->  Discord
```

A webhook address is a password. Whoever has it can post as you, or delete the webhook with one request. If the address is in a script that people run, they can get it, obfuscated or not. With a relay, all they find is the address of the relay.

## Setup

You need a Cloudflare account and Node.

```
git clone https://github.com/pufussec/discord-webhook-relay
cd discord-webhook-relay
npx wrangler secret put HOOK_LOGS
npx wrangler deploy
```

The first command asks for your webhook address and stores it on Cloudflare. It never goes in a file.

The name after `HOOK_` becomes the path, so `HOOK_LOGS` answers at `/logs`. Add as many as you like.

## Use

Roblox, from a server Script:

```lua
local http = game:GetService("HttpService")

http:PostAsync("https://YOUR_WORKER.workers.dev/logs", http:JSONEncode({
    content = "Server started",
}))
```

FiveM, from a server script:

```lua
PerformHttpRequest("https://YOUR_WORKER.workers.dev/logs", function(status)
    print(status)
end, "POST", json.encode({ content = "Server started" }), { ["Content-Type"] = "application/json" })
```

The body is the same one Discord takes, with the fields below.

## What gets through

- `content`, up to 2,000 characters
- up to 3 `embeds`, with `title`, `description`, `color`, `fields` and the text of `footer`

Everything else is removed: names, avatars, links on titles, images and files. **Mentions never ping anyone**, so nobody can call `@everyone` through you.

Each address can send 20 messages a minute. Change it in `wrangler.json`. Cloudflare counts this separately in each of its locations, so treat it as a brake and not as an exact number.

## Answers

| Status | |
|---|---|
| 204 | Sent |
| 400 | The body isn't valid, or nothing was left to send |
| 404 | No webhook with that name |
| 405 | Not a `POST` |
| 413 | Larger than 16 KB |
| 429 | Too many messages, here or on Discord |
| 502 | Discord refused it or didn't answer |

## The honest part

Anyone who finds the relay can still send text to that channel. It is limited, it can't ping and it can't delete anything, but it can be annoying. So:

- if the message can come from your game server, send it from there and not from the client;
- use one webhook for things clients send and another for things you trust;
- if somebody abuses a path, delete that secret and the others keep working.

There is no password in the request on purpose. It would be in the script too.

## Don't want to run this?

[Pufus](https://pufus.win) has relays like this one built in, next to script protection and licensing. This project is free, works alone and will stay that way.

## Tests

```
node --test
```

MIT license.
