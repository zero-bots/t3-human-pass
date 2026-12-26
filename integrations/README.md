# Connect it to other tools

- **n8n**: import `n8n-ask-human.json`, then set `HUMAN_PASS_URL` and `HUMAN_PASS_KEY`.
- **Zapier, Make and others**: add a "Webhooks: custom request" step. `POST {url}/v1/ask`, header `Authorization: Bearer {key}`, body `{"user":"ada","place":"orders"}`. Continue when `ok` is true.
- **Claude and other MCP clients**: `{ "mcpServers": { "human-pass": { "command": "node", "args": ["packages/js/bin/cli.js", "mcp"] } } }`
- **LangChain, CrewAI, AutoGen**: see `packages/python/examples`.

These need a sandbox you run yourself (`node packages/js/bin/cli.js sandbox`). Zapier can only reach one that is on the public internet.
