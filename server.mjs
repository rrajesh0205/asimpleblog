import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { Pool } from 'pg';
import service from './service.mjs';

// Everything arrives through the service declaration — never process.env.
const { db } = service.load();

const here = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.join(here, 'media');
const picsDir = path.join(mediaDir, 'pics');
fs.mkdirSync(picsDir, { recursive: true });

const pool = new Pool({
  connectionString: db.url,
  max: 1,
  idleTimeoutMillis: 10000,
});

await pool.query(`
  CREATE TABLE IF NOT EXISTS articles_article (
    id serial PRIMARY KEY,
    title varchar(100) NOT NULL,
    body text NOT NULL,
    img varchar(200) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )
`);

process.on('uncaughtException', (err) => console.error(err));
process.on('unhandledRejection', (err) => console.error(err));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

function formatDateTime(value) {
  const d = new Date(value);
  let h = d.getHours();
  const ampm = h >= 12 ? 'p.m.' : 'a.m.';
  h = h % 12 || 12;
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${h}:${minutes} ${ampm}`;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function imgPath(article) {
  return article.img ? `/media/${article.img}` : '';
}

const nav = (active, extra) => `
<nav role="navigation">
  <div id="menuToggle">
    <input type="checkbox" id="menuCheckbox" />
    <span></span>
    <span></span>
    <span></span>
    <ul id="menu">
      <li>
        <a href='/'${active === 'home' ? ' class="active"' : ''}>${active === 'home' ? 'home' : '<label for="menuCheckbox" onclick="this.parentNode.click();">Home</label>'}</a>
      </li>
      ${extra ?? ''}
      <li>
        <a href="mailto:r.rajesh@hotmail.ca" title="r.rajesh@hotmail.ca">${active === 'home' ? 'e-mail' : 'Contact'}</a>
      </li>
    </ul>
  </div>
</nav>`;

const page = (navHtml, body, withClose = true) => `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link href="static/css/style2.css" rel="stylesheet">
<link rel="stylesheet" type="text/css" href="static/css/jquery.fancybox.min.css" media="screen" />
</head>
<body>
${navHtml}
<div class="container">
<div class="fonthome">My Personal Blog<span>.</span> <br></div>
<p>Thoughts, notes and articles.</p>
${body}
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jquery/3.4.1/jquery.min.js"></script>
<script src="https://code.jquery.com/jquery-3.4.1.min.js"></script>
<script src="static/jquery.fancybox.min.js"></script>
<script src="static/css/script.js"></script>
<script>
function openNav() {
  document.getElementById("mySidenav").style.width = "250px";
  document.getElementById("main").style.marginLeft = "250px";
  document.body.style.backgroundColor = "rgba(0,0,0,0.4)";
}

function closeNav() {
  document.getElementById("mySidenav").style.width = "0";
  document.getElementById("main").style.marginLeft= "0";
  document.body.style.backgroundColor = "white";
}
</script>
${withClose ? '</body>\n</html>' : ''}`;

const articleBlock = (article, { showEdit = true } = {}) => {
  const img = imgPath(article);
  return `
        <hr>
        <br>
        <div class="article">
            <div class="artbody">
                <a href="/article/${article.id}">${escapeHtml(article.title)}</a>
            </div>
            <hr>
                <div class="artbodynew">
                    ${escapeHtml(article.body)}
                </div>
                <br>
            ${img ? `
                <center> <div class="imagediv">
                    <a href=${img} data-fancybox data-caption="..">
	                <img class='pop' src=${img} alt="" />
                    </a>

                </center>` : ''}
            <hr>
            <div class="article1">
                Posted on : ${formatDateTime(article.created_at)}
                ${String(article.updated_at) !== String(article.created_at) ? `
                Post updated on : ${formatDateTime(article.updated_at)}` : ''}
                <hr>
                ${showEdit ? `<a href="/create/${article.id}/" class="tooltipedit"> Edit this post.
                <img src="static/edit.png" width = "16" height = "16"/></a>
                    &nbsp;&nbsp;&nbsp;&nbsp;
                <hr>` : ''}
                <a href="/delete/${article.id}/" class="tooltipedit" > Delete this post.
                <img src="static/trash.png" width = "16" height = "16"/></a>
                <hr>
            </div>
        </div>`;
};

function formFields(article) {
  const title = article ? article.title : '';
  const body = article ? article.body : '';
  return `
            <p><label for="id_title">Give some title to this post</label> <input type="text" name="title" maxlength="100" required id="id_title" value="${escapeHtml(title)}"></p>
            <p><label for="id_body">Brief description of the post</label> <textarea name="body" cols="40" rows="10" required id="id_body">${escapeHtml(body)}</textarea></p>
            <p><label for="id_img">Any Image related to the Content</label> <input type="file" name="img" accept="image/*" id="id_img"></p>`;
}

const storage = multer.diskStorage({
  destination: picsDir,
  filename(req, file, cb) {
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext);
    const name = `${base}${ext}`;
    if (fs.existsSync(path.join(picsDir, name))) {
      const suffix = Math.random().toString(36).slice(2, 9);
      cb(null, `${base}_${suffix}${ext}`);
    } else {
      cb(null, name);
    }
  },
});
const upload = multer({ storage });

const app = express();
app.use('/static', express.static(path.join(here, 'static')));
app.use('/media', express.static(mediaDir));

app.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article ORDER BY created_at DESC');
    const body = rows.map((a) => articleBlock(a)).join('\n');
    res.send(page(nav('home', `      <li>
        <a href='create'>new post</a>
      </li>`), body));
  } catch (err) { next(err); }
});

app.get('/article/:pk', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article WHERE id = $1', [req.params.pk]);
    if (rows.length === 0) return res.status(404).send('Not Found');
    res.send(page(nav('home'), articleBlock(rows[0])));
  } catch (err) { next(err); }
});

app.get('/create/', (req, res) => {
  const body = `
<hr>
<br>
<div class="article">
        <form method="post" enctype="multipart/form-data">
                ${formFields(null)}
            <button type="submit">Post<span class="fullstopcolor">.</span></button>
        </form>
</div>`;
  res.send(page(nav('create'), body));
});

app.post('/create/', upload.single('img'), async (req, res, next) => {
  try {
    const title = String(req.body.title ?? '').slice(0, 100);
    const body = String(req.body.body ?? '');
    const img = req.file ? `pics/${req.file.filename}` : '';
    await pool.query(
      "INSERT INTO articles_article (title, body, img) VALUES ($1, $2, $3)",
      [title, body, img]);
    res.redirect('/');
  } catch (err) { next(err); }
});

app.get('/create/:pk/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article WHERE id = $1', [req.params.pk]);
    if (rows.length === 0) return res.status(404).send('Not Found');
    const body = `
<hr>
<br>
<div class="article">
        <form method="post" enctype="multipart/form-data">
                ${formFields(rows[0])}
            <button type="submit">Post<span class="fullstopcolor">.</span></button>
        </form>
</div>`;
    res.send(page(nav('edit'), body));
  } catch (err) { next(err); }
});

app.post('/create/:pk/', upload.single('img'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article WHERE id = $1', [req.params.pk]);
    if (rows.length === 0) return res.status(404).send('Not Found');
    const title = String(req.body.title ?? '').slice(0, 100);
    const body = String(req.body.body ?? '');
    const img = req.file ? `pics/${req.file.filename}` : rows[0].img;
    await pool.query(
      "UPDATE articles_article SET title = $1, body = $2, img = $3, updated_at = now() WHERE id = $4",
      [title, body, img, req.params.pk]);
    res.redirect('/');
  } catch (err) { next(err); }
});

app.get('/delete/:pk/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article WHERE id = $1', [req.params.pk]);
    if (rows.length === 0) return res.status(404).send('Not Found');
    const article = rows[0];
    const img = imgPath(article);
    const body = `
<hr>
<br>
<div class="article">

    <a href="/article/${article.id}">${escapeHtml(article.title)}
    <hr>
    ${escapeHtml(article.body)}
            <center>
                <br>
                ${img ? `
                <img src = ${img} style="width: 50%;
                border: 15px solid white; box-shadow: 0px 0px 10px rgba(0, 0, 0, 0.39);
                -moz-box-shadow: 0px 0px 10px rgba(0, 0, 0, 0.39);
                -webkit-box-shadow: 0px 0px 10px rgba(0, 0, 0, 0.39);  " />
                </img>` : ''}
            </center>
        </a>Delete?
        <form method="post">
        Are you sure you want to delete "${escapeHtml(article.title)}" ?<br>
        <br>
        <input type="submit" value="Delete this post." />
    </form>
</div>`;
    res.send(page(nav('home'), body));
  } catch (err) { next(err); }
});

app.post('/delete/:pk/', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM articles_article WHERE id = $1', [req.params.pk]);
    res.redirect('/');
  } catch (err) { next(err); }
});

app.get('/about/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM articles_article ORDER BY created_at DESC');
    const body = rows.map((a) => articleBlock(a, { showEdit: false })).join('\n');
    res.send(page(nav('about'), body));
  } catch (err) { next(err); }
});

app.listen(service.port(), '0.0.0.0', () => {
  console.log(`Blog listening on port ${service.port()}`);
});
