// The public privacy policy, served at /privacy. It must match what the app really does: a change
// to what is stored, who can see it, where it goes or how long it is kept updates this text and
// its date. Keeping the one-year limit on closed reports is described in MODERATION.md.
const { copy } = require('../utils/uiContract.generated');

const EFFECTIVE_DATE = 'November 30, 2026';
const email = `<a href="mailto:${copy.supportEmail}">${copy.supportEmail}</a>`;

module.exports = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Refining Fire Privacy Policy</title>
<style>
  :root { --background: #F7F7F5; --text: #1A1A1A; --secondary: #6B6B6B; --separator: #E8E8E5; --link: #B8430F; }
  @media (prefers-color-scheme: dark) {
    :root { --background: #121212; --text: #F2F2F0; --secondary: #A8A8A5; --separator: #2E2E2C; --link: #FF8A5C; }
  }
  body {
    margin: 0; padding: 32px 20px 64px; background: var(--background); color: var(--text);
    font: 17px/1.55 -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif;
    overflow-wrap: break-word;
  }
  main { max-width: 640px; margin: 0 auto; }
  h1 { font-size: 28px; line-height: 1.2; margin: 0 0 4px; }
  h2 { font-size: 20px; line-height: 1.3; margin: 32px 0 8px; padding-top: 24px; border-top: 1px solid var(--separator); }
  .date { color: var(--secondary); margin: 0 0 24px; }
  li { margin-bottom: 6px; }
  a { color: var(--link); }
</style>
</head>
<body>
<main>
<h1>Refining Fire Privacy Policy</h1>
<p class="date">Effective ${EFFECTIVE_DATE}</p>

<p>Refining Fire is a daily to-do app for individuals and groups. It is published by gingermanlabs
("we", "us"). This policy explains what information the app collects, how we use it, who can see it,
how long we keep it and how you can delete it. Questions: ${email}.</p>

<h2>What we collect</h2>
<p><strong>Information you give us:</strong></p>
<ul>
  <li>Your username, password and display name. We store your password only in a scrambled (hashed)
  form, not as the text you type.</li>
  <li>A profile photo, if you add one. The app makes a smaller copy of the photo you choose and
  uploads that copy.</li>
  <li>Your tasks, including which ones you completed on which days.</li>
  <li>The groups you create or join, their names and their tasks.</li>
  <li>Prayer requests you post. These may reveal sensitive information, such as your religious
  beliefs or your health or that of someone else. Share only what you are comfortable having your
  group read.</li>
  <li>Reports you send about another member, and the list of people you block.</li>
</ul>
<p><strong>Information collected as you use the app:</strong></p>
<ul>
  <li>Your device's time zone (for example, "America/Chicago"), so your day starts and ends at your
  midnight. We do not use GPS or ask for your location.</li>
  <li>Records such as when your account, tasks and posts were created or changed, and when you
  accepted the community rules.</li>
  <li>Server logs. These record errors and some actions, including pokes (your username, the member
  you poked and the task). Our hosting providers may also record technical information such as your
  IP address.</li>
</ul>
<p>Your phone keeps you signed in using a sign-in key held in its secure storage, and remembers
whether you chose to stay signed in. If you use Face ID, your phone handles it. We never receive
your face or fingerprint data.</p>
<p>The app does not show ads, and it contains no advertising, analytics or tracking tools.</p>

<h2>How we use it</h2>
<ul>
  <li>To create your account and keep you signed in.</li>
  <li>To show your tasks, count your streaks and run your groups.</li>
  <li>To keep the community safe: filtering objectionable words, reviewing reports, and removing
  content or suspending accounts.</li>
  <li>To fix problems and keep the service secure.</li>
</ul>
<p>We do not sell your information or use it for advertising.</p>

<h2>Who can see it</h2>
<ul>
  <li><strong>Members of your groups</strong> can see your username, display name, profile photo,
  streak, which group tasks you have completed, and the prayer requests you post in that group.
  Your personal tasks are not shown to other users.</li>
  <li><strong>Anyone with a group's invite code</strong> can join that group, and will then see what
  the group shares, including earlier prayer requests.</li>
  <li><strong>Your profile photo</strong> is stored at a web address that does not require signing
  in. Anyone who has that address can view the photo.</li>
  <li><strong>Blocking someone</strong> hides them from you and stops pokes between you. They can
  still see what you share.</li>
  <li><strong>We</strong> can access the information stored on our systems. We use that access to run
  the app, fix problems, handle reports and meet legal obligations.</li>
</ul>

<h2>Companies that help us run the app</h2>
<ul>
  <li><strong>Render</strong> hosts our server.</li>
  <li><strong>MongoDB Atlas</strong> hosts our database.</li>
  <li><strong>Cloudflare</strong> (R2 storage) stores profile photos.</li>
</ul>
<p>They handle information so that the app can work, and may do so in countries other than yours.
Any third party we share your information with must protect it at least as well as this policy
describes. We may also disclose information if the law requires it.</p>

<h2>How long we keep it</h2>
<ul>
  <li>We keep your account information until you delete your account.</li>
  <li>Deleting a task stops it from repeating, but the records of earlier days are kept so that
  streaks do not change. Records of completed group tasks are also kept when an admin deletes the
  task.</li>
  <li>A prayer request you delete is removed from the group.</li>
  <li>A report includes a copy of what the reported person had shared at the time: names, profile
  photo, prayer requests in groups shared with the reporter, and the names and tasks of those groups
  that the reported person runs. We keep reports while we review them. We delete each report and
  its copies one year after we close it, even if an account involved has been deleted.</li>
  <li>Server logs, and any backups kept by the companies above, may remain for a time after
  information is deleted, according to those companies' schedules.</li>
</ul>

<h2>Deleting your account and your choices</h2>
<p>To delete your account, open <strong>Profile</strong>, tap <strong>Delete Account</strong> and
enter your password. This is permanent. It deletes your account, profile photo, tasks, task history,
streaks, prayer requests and block list.</p>
<p>What stays:</p>
<ul>
  <li>Groups with other members remain, including their names and tasks, even if you created them.
  If you were the admin, the longest-standing member takes over. A group with no one else in it is
  deleted.</li>
  <li>Other members' own task history.</li>
  <li>Reports, for the period described above. A report you sent is no longer linked to your
  account. A report about you keeps its copy of what you had shared.</li>
</ul>
<p>You can stop us collecting information by no longer using the app, and ask us to remove what we
hold by deleting your account. To ask what we hold about you, to correct it or to get help deleting
it, email ${email}. Accounts have no email address, so we may need more information to confirm that
an account is yours, and we cannot act on a request if we cannot confirm it.</p>

<h2>Children</h2>
<p>Refining Fire is for people aged 13 and older. Do not use it if you are under 13. We do not
knowingly collect information from children under 13. If you believe a child under 13 has an
account, email ${email} and we will delete it.</p>

<h2>Changes</h2>
<p>If we change this policy, we will update this page and the date at the top.</p>

<h2>Contact</h2>
<p>gingermanlabs<br>${email}</p>
</main>
</body>
</html>
`;
