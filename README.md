# Paseo Lific

A Paseo plugin for browsing open Lific tickets and starting chats with ticket context attached. The sidebar shows only Paseo projects that already have a Lific repository binding.

## Setup

Requirements: Paseo 0.21.1 or newer, Node.js and npm for local installation, and an authenticated Lific CLI on the machine running the Paseo daemon. The plugin uses the CLI's HTTP backend; it does not require a separate Lific MCP server.

1. Configure `LIFIC_URL` for the daemon's environment and sign in as the user running the daemon. Replace the example URL with your Lific instance:

   ```sh
   export LIFIC_URL=https://lific.example.com
   lific login --url "$LIFIC_URL"
   ```

   An export in your current shell doesn't update an already running daemon. On macOS, if the daemon doesn't have `LIFIC_URL`, the plugin looks for the CLI configuration in a login zsh shell.

2. To link an existing Lific project, run this from its registered Paseo Git repository. Omit the project ID to inspect the existing binding without changing it:

   ```sh
   lific --backend http bind PROJECT-ID
   lific --backend http bind
   ```

3. Enable trusted plugins on the target host in Paseo. From this checkout on that host, install the plugin:

   ```sh
   npm ci
   npm run typecheck
   paseo plugin install "$PWD"
   paseo plugin ls paseo-lific
   ```

   Approve the plugin in the Paseo app if prompted. Only install plugins you trust: they run unsandboxed and can access the daemon user's files and credentials.

## Using the plugin

- **Browse tickets:** Open **Lific** in the sidebar and select a project. The list groups open tickets into **In progress**, **To do**, and **Backlog**. Click a ticket to read its Markdown description or open it in Lific.
- **Filter & sort:** Search by ticket ID or title, narrow the list to a status, and sort within each status group by priority, ID, title, or Lific order. Priority runs from urgent to low, with unprioritized tickets last. Select **Apply** to save the view on this device across projects and app sessions. **Reset** restores all open statuses and Lific's ordering.
- **Manage projects:** Use **Manage projects** to reorder or hide tabs for that host. Hiding a project does not unlink it from Lific or discard its saved position.
- **Start a chat:** In a ticket's detail view, select **New chat** to open a configurable draft for the linked project. The ticket is attached on desktop. If the compact draft prompts you to open the model controls, do so to finish attaching it. Choose the model and workspace options, then submit when ready; the plugin doesn't send a message automatically.
- **Attach a ticket manually:** In a chat or the **New workspace** composer, open **Add attachment → Attach Lific ticket** and search by ID or title. Attachments contain a snapshot of the ticket ID, title, URL, and description, not comments or files.

## Caching and refresh

The Paseo host caches linked projects, open-ticket summaries, and descriptions it has fetched. Saved snapshots are usable for up to 24 hours. Attachment search checks cached IDs and titles first, fetches missing descriptions for matching tickets, and falls back to live Lific search if no cached result can be returned. Live search is instance-wide on the connected Lific server, not limited to the current project.

The plugin warms the linked-project and open-ticket caches when it loads, then about every five minutes while a Paseo client is connected. The Lific view doesn't have to be open. A failed ticket refresh keeps the last successful snapshot; descriptions are fetched on demand. Use **Refresh** in the plugin to fetch updates immediately.

## Development

After changing the source, run `npm run typecheck` and `paseo plugin reload paseo-lific`. Use `paseo plugin logs paseo-lific` for host-side errors.

## License

[MIT](LICENSE)
