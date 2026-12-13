import './clock.js';
import {
  createBlogPost,
  deleteBlogPost,
  loadBlogPosts,
  MAX_IMAGES_PER_POST,
  resolveBlogImageUrl,
  updateBlogPost,
} from './blogs-api.js';
import { escapeHtml } from './csv.js';
import { getActiveSession } from './storage.js';

const navDashboardWrap = document.getElementById('nav-dashboard-wrap');
const toggleComposerBtn = document.getElementById('toggle-composer-btn');
const publicNoteEl = document.getElementById('blog-public-note');
const searchInput = document.getElementById('blog-search');
const mineWrap = document.getElementById('blog-mine-wrap');
const mineCheckbox = document.getElementById('blog-filter-mine');

const composerPanel = document.getElementById('blog-composer-panel');
const composerHeading = document.getElementById('composer-heading');
const composerAuthNote = document.getElementById('composer-auth-note');
const blogForm = document.getElementById('blog-form');
const titleInput = document.getElementById('blog-title');
const bodyInput = document.getElementById('blog-body');
const imagesInput = document.getElementById('blog-images');
const previewsEl = document.getElementById('blog-image-previews');
const submitBtn = document.getElementById('blog-submit');
const cancelEditBtn = document.getElementById('blog-cancel-edit');

const statusEl = document.getElementById('blogs-status');
const blogsListEl = document.getElementById('blogs-list');

let activeSession = null;
let allPosts = [];

// Composer state for create / edit
let editingPostId = null;
let keptExistingPaths = [];
let removedExistingPaths = [];
let pendingFiles = [];

function formatTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

function renderComposerState() {
  const isLoggedIn = Boolean(activeSession);
  const canWrite = Boolean(activeSession && activeSession.mode !== 'demo');

  if (!isLoggedIn) {
    composerAuthNote.hidden = false;
    composerAuthNote.innerHTML =
      '<a href="./index.html">Sign in with your Student ID</a> to publish blog posts and upload pictures.';
    blogForm.hidden = true;
  } else if (!canWrite) {
    composerAuthNote.hidden = false;
    composerAuthNote.textContent =
      'Demo Mode is read-only. Sign in with an approved Student ID to publish blog posts.';
    blogForm.hidden = true;
  } else {
    composerAuthNote.hidden = true;
    composerAuthNote.textContent = '';
    blogForm.hidden = false;
  }

  composerHeading.textContent = editingPostId ? 'Edit Blog Post' : 'New Blog Post';
  submitBtn.textContent = editingPostId ? 'Save Changes' : 'Publish Post';
  cancelEditBtn.hidden = !editingPostId;
}

function renderImagePreviews() {
  const existingItems = keptExistingPaths.map((path, idx) => ({
    kind: 'existing',
    idx,
    src: resolveBlogImageUrl(path),
    label: path.split('/').pop() || 'Image',
  }));

  const newItems = pendingFiles.map((file, idx) => ({
    kind: 'new',
    idx,
    src: URL.createObjectURL(file),
    label: file.name,
  }));

  const combined = [...existingItems, ...newItems];
  if (combined.length === 0) {
    previewsEl.innerHTML = '';
    return;
  }

  previewsEl.innerHTML = combined
    .map(
      (item) => `
        <div class="blog-preview-item">
          <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.label)}" data-revoke="${item.kind === 'new' ? '1' : '0'}">
          <div class="blog-preview-meta">
            <span>${escapeHtml(item.label)}</span>
            <button type="button" class="remove-preview-btn" data-kind="${item.kind}" data-idx="${item.idx}">Remove</button>
          </div>
        </div>
      `
    )
    .join('');

  previewsEl.querySelectorAll('img[data-revoke="1"]').forEach((img) => {
    img.addEventListener('load', () => URL.revokeObjectURL(img.src), { once: true });
  });
}

function resetComposer({ close = false } = {}) {
  editingPostId = null;
  keptExistingPaths = [];
  removedExistingPaths = [];
  pendingFiles = [];
  blogForm.reset();
  renderImagePreviews();
  renderComposerState();

  if (close) {
    composerPanel.hidden = true;
    toggleComposerBtn.textContent = '[+] Write Blog Post';
  }
}

function renderPosts() {
  const query = searchInput.value.trim().toLowerCase();
  const mineOnly = Boolean(mineCheckbox.checked && activeSession?.userId);

  const filtered = allPosts.filter((post) => {
    if (mineOnly && post.user_id !== activeSession.userId) return false;
    if (query) {
      const hay = `${post.title} ${post.body} ${post.author_name} ${post.author_student_id}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    blogsListEl.innerHTML = '<p class="muted">No blog posts match your view yet.</p>';
    return;
  }

  blogsListEl.innerHTML = filtered
    .map((post) => {
      const authorLabel = post.author_student_id
        ? `${post.author_name} (${post.author_student_id})`
        : post.author_name || 'Student';

      const createdText = formatTimestamp(post.created_at);
      const isEdited =
        post.updated_at &&
        post.created_at &&
        post.updated_at.slice(0, 16) !== post.created_at.slice(0, 16);

      const canEdit =
        activeSession &&
        activeSession.mode !== 'demo' &&
        activeSession.userId === post.user_id;
      const canDelete =
        activeSession &&
        activeSession.mode !== 'demo' &&
        (activeSession.userId === post.user_id || activeSession.role === 'admin');

      const images = (post.image_paths || [])
        .map((path) => {
          const url = resolveBlogImageUrl(path);
          if (!url) return '';
          return `
            <a class="blog-image-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">
              <img src="${escapeHtml(url)}" alt="Picture attached to ${escapeHtml(post.title)}" loading="lazy">
            </a>
          `;
        })
        .filter(Boolean)
        .join('');

      const bodyHtml = String(post.body || '')
        .split(/\n{2,}/)
        .map((para) => `<p class="blog-paragraph">${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
        .join('');

      return `
        <article class="item-box blog-post" data-post-id="${escapeHtml(post.id)}">
          <div class="box-header">
            <h2 class="blog-post-title">${escapeHtml(post.title)}</h2>
            <small class="muted">${escapeHtml(createdText)}${isEdited ? ' (edited)' : ''}</small>
          </div>
          <p class="blog-post-meta"><small>By ${escapeHtml(authorLabel)}</small></p>
          <div class="blog-post-body">${bodyHtml}</div>
          ${images ? `<div class="blog-gallery">${images}</div>` : ''}
          ${
            canEdit || canDelete
              ? `<p class="blog-post-actions">
                  ${canEdit ? `<button type="button" class="edit-post-btn" data-id="${escapeHtml(post.id)}">Edit</button>` : ''}
                  ${canDelete ? `<button type="button" class="delete-post-btn" data-id="${escapeHtml(post.id)}">Delete</button>` : ''}
                </p>`
              : ''
          }
        </article>
      `;
    })
    .join('');
}

toggleComposerBtn.addEventListener('click', () => {
  const willOpen = composerPanel.hidden;
  composerPanel.hidden = !willOpen;
  toggleComposerBtn.textContent = willOpen ? '[-] Close Editor' : '[+] Write Blog Post';
  renderComposerState();
});

cancelEditBtn.addEventListener('click', () => {
  resetComposer({ close: true });
});

imagesInput.addEventListener('change', () => {
  statusEl.textContent = '';
  const chosen = Array.from(imagesInput.files || []);
  const availableSlots = MAX_IMAGES_PER_POST - keptExistingPaths.length - pendingFiles.length;

  if (chosen.length > availableSlots) {
    statusEl.textContent = `You can attach up to ${MAX_IMAGES_PER_POST} pictures per post.`;
  }

  const accepted = chosen.slice(0, Math.max(0, availableSlots));
  pendingFiles = [...pendingFiles, ...accepted];
  imagesInput.value = '';
  renderImagePreviews();
});

previewsEl.addEventListener('click', (event) => {
  const btn = event.target.closest('.remove-preview-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  if (btn.dataset.kind === 'existing') {
    const [removed] = keptExistingPaths.splice(idx, 1);
    if (removed) removedExistingPaths.push(removed);
  } else {
    pendingFiles.splice(idx, 1);
  }
  renderImagePreviews();
});

blogForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  statusEl.textContent = '';

  const title = titleInput.value.trim();
  const body = bodyInput.value.trim();
  if (!title || !body) {
    statusEl.textContent = 'Enter both a title and post content.';
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = editingPostId ? 'Saving...' : 'Publishing...';

  try {
    if (editingPostId) {
      await updateBlogPost(activeSession, editingPostId, {
        title,
        body,
        keptPaths: keptExistingPaths,
        newFiles: pendingFiles,
        removedPaths: removedExistingPaths,
      });
      statusEl.textContent = 'Blog post updated.';
    } else {
      await createBlogPost(activeSession, {
        title,
        body,
        files: pendingFiles,
      });
      statusEl.textContent = 'Blog post published.';
    }

    resetComposer({ close: true });
    const result = await loadBlogPosts(activeSession);
    allPosts = result.posts;
    renderPosts();
  } catch (error) {
    statusEl.textContent = error.message || 'Could not save blog post.';
  } finally {
    submitBtn.disabled = false;
    renderComposerState();
  }
});

blogsListEl.addEventListener('click', async (event) => {
  const editBtn = event.target.closest('.edit-post-btn');
  const deleteBtn = event.target.closest('.delete-post-btn');

  if (editBtn) {
    const post = allPosts.find((p) => p.id === editBtn.dataset.id);
    if (!post) return;

    editingPostId = post.id;
    titleInput.value = post.title || '';
    bodyInput.value = post.body || '';
    keptExistingPaths = [...(post.image_paths || [])];
    removedExistingPaths = [];
    pendingFiles = [];

    composerPanel.hidden = false;
    toggleComposerBtn.textContent = '[-] Close Editor';
    renderComposerState();
    renderImagePreviews();
    composerPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  if (deleteBtn) {
    const post = allPosts.find((p) => p.id === deleteBtn.dataset.id);
    if (!post) return;
    if (!window.confirm(`Delete "${post.title}"?`)) return;

    statusEl.textContent = '';
    deleteBtn.disabled = true;
    try {
      await deleteBlogPost(activeSession, post);
      if (editingPostId === post.id) {
        resetComposer({ close: true });
      }
      const result = await loadBlogPosts(activeSession);
      allPosts = result.posts;
      statusEl.textContent = 'Blog post deleted.';
      renderPosts();
    } catch (error) {
      statusEl.textContent = error.message || 'Could not delete blog post.';
      deleteBtn.disabled = false;
    }
  }
});

searchInput.addEventListener('input', renderPosts);
mineCheckbox.addEventListener('change', renderPosts);

async function init() {
  activeSession = await getActiveSession();
  if (activeSession) {
    navDashboardWrap.hidden = false;
    toggleComposerBtn.hidden = false;
    if (publicNoteEl) publicNoteEl.hidden = true;
    if (activeSession.mode !== 'demo') {
      mineWrap.hidden = false;
    }
  } else {
    toggleComposerBtn.hidden = true;
    if (publicNoteEl) publicNoteEl.hidden = false;
  }

  renderComposerState();

  try {
    const { posts, note } = await loadBlogPosts(activeSession);
    allPosts = posts;
    if (note) statusEl.textContent = note;
    renderPosts();
  } catch (error) {
    statusEl.textContent = error.message || 'Could not load blog posts.';
  }
}

init();

