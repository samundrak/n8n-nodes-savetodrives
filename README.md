# n8n-nodes-savetodrives

An [n8n](https://n8n.io) community node for [SaveToDrives](https://savetodrives.com): save and copy files to Google Drive, Dropbox, Box, pCloud, S3-compatible storage, WebDAV, SFTP and other drives you have connected to your SaveToDrives account, and post a video from one of those drives to your own YouTube, Instagram, Facebook Page and LinkedIn.

Give it a link and our servers fetch the file, so a large file never passes through your n8n instance.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Good to know](#good-to-know)

## Installation

In n8n, open the nodes panel, search for **SaveToDrives** and add it. If it does not appear, an instance owner or admin can install `n8n-nodes-savetodrives` under **Settings → Community nodes**. See n8n's [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. Create a free account at [savetodrives.com](https://savetodrives.com) and connect a drive.
2. On your **Profile** page, under **API keys**, create a key. It is shown only once.
3. In n8n, create a **SaveToDrives API** credential and paste the key.

A key can list your drives and files, and save or copy files. It can't delete or move anything. It can publish only if you tick **Let this key publish videos to my channels** when you create it. Delete a key on your Profile page to cut off access at once.

## Operations

| Resource | Operation | What it does |
|---|---|---|
| File | Save From URL | Save the file behind a link to one or more drives |
| File | Upload | Send a file from your workflow to one or more drives |
| File | Copy | Copy a file from one drive to others |
| File | Get Many | List the files in a drive |
| Post | Publish | Post a video from a drive to up to five of your channels |
| Drive | Get Many | List your connected drives |
| Transfer | Get | Check how a transfer is doing |

The three sending operations wait for the file to arrive by default. A failed transfer stops the workflow with the reason. A transfer still running after the time limit carries on, and is returned with status `running`: check it later with **Transfer: Get**.

The node can also be used as a tool by n8n's AI Agent.

### Post: Publish

Posts one video that is already in one of your drives to the channels you connected to SaveToDrives. You write the title and text; nothing is taken from a link.

- **Needs** a key with publishing switched on, and a paid plan or a Day Pass.
- **Audience** starts as Private, so a test run is not a public post. Instagram and Facebook Pages have no audience setting: a post there is always public. LinkedIn takes Public or Connections Only.
- **Title** is used on YouTube, Facebook Pages and video hosts. **Text** is the description there, and the caption on Instagram and LinkedIn.
- **Publish At** holds a YouTube video private until the time you give.
- **TikTok** is not in the list. TikTok asks the creator to confirm each post, so those are made on savetodrives.com.
- If n8n sends the same post again in one run (Retry On Fail, or a lost answer), nothing is posted twice.
- The result has `postUrl` once the post is up.

## Good to know

- **Google Drive** shows only the files you picked for SaveToDrives or that it saved, listed together rather than by folder.
- **Upload** holds the file in n8n's memory. For a large file that is already online, use **Save From URL** instead.
- Transfers count towards your plan's monthly allowance.
- Some sources are refused, including YouTube and TikTok.

## Compatibility

Built with `@n8n/node-cli` for the n8n nodes API version 1.

## Resources

- [SaveToDrives](https://savetodrives.com)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- Support: support@savetodrives.com

## License

[MIT](LICENSE)
