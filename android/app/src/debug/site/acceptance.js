(() => {
  const localFetch = window.fetch.bind(window);
  const email = 'abnahme@morelscout.invalid';
  const password = 'MorelScout-Test-36';
  const user = {id: '00000000-0000-4000-8000-000000000001', email, user_metadata: {username: 'Abnahme'}};
  const key = 'morelscout-test-fixtures.';
  const data = (name, fallback = {}) => JSON.parse(localStorage.getItem(key + name) || JSON.stringify(fallback));
  const save = (name, value) => localStorage.setItem(key + name, JSON.stringify(value));
  const json = (value, status = 200) => Response.json(value, {status});
  const empty = () => new Response(null, {status: 204});

  function session() {
    return {user, access_token: 'offline-access', refresh_token: 'offline-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600};
  }

  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        const images = node.matches('img') ? [node] : node.querySelectorAll('img');
        for (const image of images) {
          const url = new URL(image.src || '/', location.href);
          if (url.origin !== location.origin || url.pathname !== '/__acceptance/functions/v1/forum-photo') continue;
          const rows = [...data('topics', []), ...data('replies', [])];
          const row = rows.find(candidate => Array.from(url.searchParams.values()).includes(candidate.id));
          const value = row && data('photos')[row.photo_path];
          if (value) image.src = value;
        }
      }
    }
  }).observe(document, {subtree: true, childList: true});

  window.fetch = async (input, options) => {
    const target = new URL(input instanceof Request ? input.url : input, location.href);
    if (target.protocol === 'data:' || (target.protocol === 'blob:' && target.origin === location.origin)) return localFetch(input, options);
    if (target.origin !== location.origin) return json({error: 'Offline acceptance build'}, 403);
    if (!target.pathname.startsWith('/__acceptance/')) return localFetch(input, options);
    const path = target.pathname.slice('/__acceptance'.length);
    const request = new Request(target, options);
    const method = request.method;
    const authorized = request.headers.get('Authorization') === 'Bearer offline-access';
    if (path === '/auth/v1/token' && method === 'POST') {
      const body = await request.json();
      const grant = target.searchParams.get('grant_type');
      if (grant === 'password' && body.email === email && body.password === password) return json(session());
      if (grant === 'refresh_token' && body.refresh_token === 'offline-refresh') {
        save('refreshes', data('refreshes', 0) + 1);
        return json(session());
      }
      return json({error: 'invalid_grant'}, 400);
    }
    if (path === '/auth/v1/signup') return json({error: 'Use the supplied offline test account'}, 403);
    if (path === '/auth/v1/logout' && authorized) return empty();
    if (path === '/rest/v1/member_profiles' && authorized) {
      if (method === 'POST') {
        save('profile', await request.json());
        return empty();
      }
      return json([data('profile', {username: 'Abnahme', avatar: 'morel'})]);
    }
    if (path === '/rest/v1/private_journal_entries' && authorized) {
      const entries = data('journal');
      if (method === 'POST') {
        const row = await request.json();
        if (row.user_id !== user.id || !row.entry_id) return json({error: 'invalid journal row'}, 400);
        entries[row.entry_id] = row;
        save('journal', entries);
        return empty();
      }
      const offset = Number(target.searchParams.get('offset')) || 0;
      return json(Object.values(entries).slice(offset, offset + 50));
    }
    const forumPhoto = path.startsWith('/storage/v1/object/forum-photos/');
    const avatar = path.endsWith('/member-avatars/' + user.id + '/avatar.jpg') && path.startsWith('/storage/v1/object/');
    if (avatar && method === 'GET' && authorized) {
      const encoded = data('photos').avatar;
      return encoded ? localFetch(encoded) : json({error: 'No avatar'}, 404);
    }
    if ((forumPhoto || avatar) && method === 'POST' && authorized) {
      const photo = await request.blob();
      if (!photo.size || photo.type !== 'image/jpeg') return json({error: 'invalid photo'}, 400);
      const encoded = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(photo);
      });
      const photos = data('photos');
      photos[avatar ? 'avatar' : path.slice('/storage/v1/object/forum-photos/'.length)] = encoded;
      save('photos', photos);
      return empty();
    }
    if (path === '/storage/v1/object/forum-photos' && method === 'DELETE' && authorized) {
      const {prefixes} = await request.json();
      const photos = data('photos');
      for (const photo of prefixes) delete photos[photo];
      save('photos', photos);
      return empty();
    }
    if ((path === '/rest/v1/forum_topics' || path === '/rest/v1/forum_replies') && method === 'POST' && authorized) {
      const row = await request.json();
      if (row.photo_path && !data('photos')[row.photo_path]) return json({error: 'missing photo'}, 400);
      const name = path.endsWith('topics') ? 'topics' : 'replies';
      const rows = data(name, []);
      rows.push({...row, author: 'Abnahme', avatar: 'morel', mine: true, likes: 0,
        liked: false, own_photo_path: row.photo_path, has_photo: !!row.photo_path, created_at: new Date().toISOString()});
      save(name, rows);
      return empty();
    }
    if (path === '/rest/v1/rpc/morelscout_forum_feed') {
      return json({moderator: false, topics: data('topics', []), replies: data('replies', [])});
    }
    if (method === 'GET' || path.startsWith('/rest/v1/rpc/')) return json([]);
    return json({error: 'Unsupported offline fixture'}, 404);
  };
})();
