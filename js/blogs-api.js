import { getSupabaseClient, isSupabaseConfigured } from './supabase.js';

const BLOG_BUCKET = 'blog-images';
export const MAX_IMAGES_PER_POST = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIM = 1400;

const SAMPLE_DIAGRAM_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="260" viewBox="0 0 640 260">' +
      '<rect width="640" height="260" fill="#ffffff" stroke="#000000" stroke-width="2"/>' +
      '<text x="24" y="34" font-family="monospace" font-size="14" font-weight="bold">CS 201 — Half-Adder Gate Sketch</text>' +
      '<rect x="60" y="75" width="120" height="50" fill="none" stroke="#000000" stroke-width="1.5"/>' +
      '<text x="98" y="105" font-family="monospace" font-size="13">XOR</text>' +
      '<rect x="60" y="155" width="120" height="50" fill="none" stroke="#000000" stroke-width="1.5"/>' +
      '<text x="98" y="185" font-family="monospace" font-size="13">AND</text>' +
      '<line x1="180" y1="100" x2="330" y2="100" stroke="#000000" stroke-width="1.5"/>' +
      '<text x="342" y="105" font-family="monospace" font-size="13">SUM = A ⊕ B</text>' +
      '<line x1="180" y1="180" x2="330" y2="180" stroke="#000000" stroke-width="1.5"/>' +
      '<text x="342" y="185" font-family="monospace" font-size="13">CARRY = A · B</text>' +
    '</svg>'
  );

const DEMO_BLOG_POSTS = [
  {
    id: 'demo-post-1',
    user_id: 'demo',
    author_name: 'Demo Student',
    author_student_id: 'DEMO-001',
    title: 'Notes on Building a Ripple-Carry Adder in CS 201',
    body:
      'While working through the Computation Structures readings, drawing the half-adder and full-adder gate diagrams by hand made propagation delay much easier to trace.\n\nTip: always verify truth tables for carry-in = 0 and carry-in = 1 before wiring multi-bit stages.',
    image_paths: [SAMPLE_DIAGRAM_SVG],
    created_at: new Date(Date.now() - 86400 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 86400 * 1000).toISOString(),
    isDemoSeed: true,
  },
];

function sanitizeFilename(name) {
  return String(name || 'image')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'image';
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode image: ${file.name}`));
    };
    img.src = objectUrl;
  });
}

/**
 * Validates an image file and resizes large photos client-side before upload.
 */
async function prepareImageForUpload(file) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error(`Unsupported file "${file?.name || ''}". Select an image file.`);
  }

  // Keep GIFs intact so animations are preserved.
  if (file.type === 'image/gif') {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`GIF "${file.name}" exceeds the 5 MB limit.`);
    }
    return { blob: file, ext: 'gif', contentType: 'image/gif' };
  }

  const img = await loadImageElement(file);
  const needsResize =
    img.width > MAX_IMAGE_DIM ||
    img.height > MAX_IMAGE_DIM ||
    file.size > 1.5 * 1024 * 1024;

  if (!needsResize && file.size <= MAX_IMAGE_BYTES) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    return { blob: file, ext, contentType: file.type || 'image/jpeg' };
  }

  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const ext = outType === 'image/png' ? 'png' : 'jpg';

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, outType, 0.85)
  );
  if (!blob) {
    throw new Error(`Failed to process image "${file.name}".`);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image "${file.name}" is still over 5 MB after compression.`);
  }
  return { blob, ext, contentType: outType };
}

export function resolveBlogImageUrl(path) {
  const clean = String(path || '').trim();
  if (!clean) return '';
  if (/^(https?:\/\/|data:)/i.test(clean)) return clean;

  const client = getSupabaseClient();
  if (!client) return clean;
  const { data } = client.storage.from(BLOG_BUCKET).getPublicUrl(clean);
  return data?.publicUrl || '';
}

export async function loadBlogPosts(session) {
  if (!isSupabaseConfigured()) {
    return { posts: DEMO_BLOG_POSTS, note: 'Supabase is not configured. Showing sample blog posts.' };
  }

  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('blog_posts')
      .select('id, user_id, author_name, author_student_id, title, body, image_paths, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const posts = (data || []).map((row) => ({
      ...row,
      image_paths: Array.isArray(row.image_paths) ? row.image_paths : [],
    }));

    if (posts.length === 0 && session?.mode === 'demo') {
      return { posts: DEMO_BLOG_POSTS, note: 'Demo Mode: showing sample blog post.' };
    }
    return { posts, note: '' };
  } catch (error) {
    if (session?.mode === 'demo') {
      return { posts: DEMO_BLOG_POSTS, note: 'Demo Mode: showing sample blog post.' };
    }
    throw error;
  }
}

async function uploadBlogImages(session, files) {
  const list = Array.from(files || []);
  if (list.length === 0) return [];
  if (list.length > MAX_IMAGES_PER_POST) {
    throw new Error(`You can attach up to ${MAX_IMAGES_PER_POST} pictures per post.`);
  }

  const client = getSupabaseClient();
  const uploadedPaths = [];

  try {
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      const prepared = await prepareImageForUpload(file);
      const base = sanitizeFilename(file.name.replace(/\.[^.]+$/, ''));
      const objectPath = `${session.userId}/${Date.now()}-${i}-${base}.${prepared.ext}`;

      const { error } = await client.storage
        .from(BLOG_BUCKET)
        .upload(objectPath, prepared.blob, {
          contentType: prepared.contentType,
          upsert: false,
        });

      if (error) throw error;
      uploadedPaths.push(objectPath);
    }
    return uploadedPaths;
  } catch (error) {
    if (uploadedPaths.length > 0) {
      await client.storage.from(BLOG_BUCKET).remove(uploadedPaths).catch(() => {});
    }
    throw error;
  }
}

export async function createBlogPost(session, { title, body, files }) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to publish blog posts.');
  }

  const cleanTitle = String(title || '').trim();
  const cleanBody = String(body || '').trim();
  if (!cleanTitle || !cleanBody) {
    throw new Error('Enter both a title and post content.');
  }

  const uploadedPaths = await uploadBlogImages(session, files);
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('blog_posts')
    .insert({
      user_id: session.userId,
      title: cleanTitle,
      body: cleanBody,
      image_paths: uploadedPaths,
    })
    .select('id')
    .single();

  if (error) {
    if (uploadedPaths.length > 0) {
      await client.storage.from(BLOG_BUCKET).remove(uploadedPaths).catch(() => {});
    }
    throw error;
  }

  return data;
}

export async function updateBlogPost(
  session,
  postId,
  { title, body, keptPaths = [], newFiles = [], removedPaths = [] }
) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to edit blog posts.');
  }

  const cleanTitle = String(title || '').trim();
  const cleanBody = String(body || '').trim();
  if (!cleanTitle || !cleanBody) {
    throw new Error('Enter both a title and post content.');
  }

  if (keptPaths.length + newFiles.length > MAX_IMAGES_PER_POST) {
    throw new Error(`A post can have at most ${MAX_IMAGES_PER_POST} pictures.`);
  }

  const uploadedPaths = await uploadBlogImages(session, newFiles);
  const nextPaths = [...keptPaths, ...uploadedPaths];
  const client = getSupabaseClient();

  const { error } = await client
    .from('blog_posts')
    .update({
      title: cleanTitle,
      body: cleanBody,
      image_paths: nextPaths,
      updated_at: new Date().toISOString(),
    })
    .eq('id', postId)
    .eq('user_id', session.userId);

  if (error) {
    if (uploadedPaths.length > 0) {
      await client.storage.from(BLOG_BUCKET).remove(uploadedPaths).catch(() => {});
    }
    throw error;
  }

  const storageRemovals = removedPaths.filter((p) => !/^(https?:\/\/|data:)/i.test(p));
  if (storageRemovals.length > 0) {
    await client.storage.from(BLOG_BUCKET).remove(storageRemovals).catch(() => {});
  }
}

export async function deleteBlogPost(session, post) {
  if (!session || session.mode === 'demo') {
    throw new Error('Demo mode is read-only. Sign in with a Student ID to delete blog posts.');
  }

  const client = getSupabaseClient();
  const { error } = await client
    .from('blog_posts')
    .delete()
    .eq('id', post.id);

  if (error) throw error;

  const storagePaths = (post.image_paths || []).filter(
    (p) => !/^(https?:\/\/|data:)/i.test(p)
  );
  if (storagePaths.length > 0) {
    await client.storage.from(BLOG_BUCKET).remove(storagePaths).catch(() => {});
  }
}

