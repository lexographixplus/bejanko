# Portfolio Studio

For remote editing, follow the [Coolify deployment guide](COOLIFY.md). Production Studio lives at `/admin/` on your HTTPS domain. Its Publish button updates the public website immediately.

For local use, start the editor below. It creates an independent copy of the portfolio and writes an offline `index.html`.

## Local setup

Use Node.js 20.9 or later and npm. For a fresh copy, run `npm ci` once to install the image processor. From this folder run `npm start`.

- [Website](http://127.0.0.1:4178/)
- [Studio](http://127.0.0.1:4178/admin/)

On the first visit, choose a password of at least 12 characters. The first person to complete setup on this computer sets the password. Store it in your password manager. There is one account. Use **Security** to change the password or sign out. Sessions expire after 45 minutes of inactivity or 8 hours and end on server restart. The server accepts connections only on the local loopback address. Keep it local.

## Editing locally

1. Choose a section in the sidebar. On a phone, open the menu in the top left.
2. Change the text. Drafts save automatically after a short pause. You can also press Ctrl+S or Cmd+S. Wait for **Draft saved** before leaving. Keep one editing tab open at a time.
3. For lists, open a row to edit details, change its position, hide it or remove it. Use **Add entry** for additional items. Blank details make an entry display as plain text.
4. In **Photos**, choose **Opening** or **Contact**. Drop a JPEG, PNG or WebP onto the photo or select **Change photo**. Use a still image up to 12 MB and 50 megapixels. Wide landscape images work best. Add an image description for a meaningful photo. Leave it empty for decoration.
5. Use the desktop and mobile icons to check the preview and adjust the focal point for each layout. One axis may already fit the entire image. Its slider only has an effect when the image is cropped along that axis. **Restore original** returns to the design’s initial photo and position.
6. **Publish** updates this computer’s portfolio, the standalone `index.html` and the static files in `site/`. The saved draft and the published version are separate. Changes do not go online automatically.
7. **Export website** downloads the last published site as a single HTML file including its images and fonts.

## Local files and backups

- For static hosting without remote editing, use only the files inside `site/` or the exported single HTML file. Never host the whole project or expose the local editor to the internet.
- Back up `studio/content.json` and `studio/.private/` privately together. The latter contains the password hash and compressed uploads, including previous uploads. Treat this folder as private. It is excluded from the project ZIP. Keep your original source photographs separately.
- To recover a lost password, stop the local server and move `studio/.private/password.json` to a secure backup location. Restart and set a new password immediately. Keep all uploaded images in place.
- `npm run build` regenerates the static website from the published content. Edit `studio/render.mjs`, `site/style.css` and `site/app.js` for public design changes. The admin files live in `studio/`.
- The placeholder river landscape is AI-generated. Import your own content through Studio. Keep your private Studio file outside Git. Cormorant Garamond and DM Sans licences are in `site/media/`.
