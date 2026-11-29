import {api, communityEnabled, communitySpecies} from './community.js';
import {t} from './i18n.js';

async function encodePhoto(file) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 800 / Math.max(image.width,image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d',{alpha:false});
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally {
    image.close();
  }
}

export function initExperiences({node,button,card,gallery,displayDate,getSession}) {
  const output = document.getElementById('experience-feed');
  const status = document.getElementById('experience-status');
  const actions = document.getElementById('experience-actions');
  const refreshButton = document.getElementById('experience-refresh');
  const habitatTypes = ['floodplain','orchard','other'];
  const label = key => t('experience.'+key);
  let generation = 0;
  let access = {};
  let session;
  const rpc = (name,body) => api('/rest/v1/rpc/experience_'+name,{token:session?.token,body});
  const signInLink = node('a',t('community.signInHint'));
  signInLink.href = '#profil';

  function field(form,key,{tag='input',max,required=false,choices=[]}={}) {
    const wrapper = node('label',label(key));
    const input = node(tag);
    input.name = key;
    input.required = required;
    if (max) input.maxLength = max;
    if (tag === 'select') input.add(new Option(label('optional'),''));
    for (const [value,text] of choices) input.add(new Option(text,value));
    wrapper.append(input);
    form.append(wrapper);
    return input;
  }

  async function busy(control,action) {
    const running = generation;
    control.disabled = true;
    try {
      await action(() => running === generation);
    } catch (error) {
      if (running === generation) status.textContent = label(error.message === 'Photo' ? 'photosInvalid' : 'error');
    } finally {
      control.disabled = false;
    }
  }

  function editor(host,post,reply) {
    const isReply = reply !== undefined;
    const form = node('form','','card');
    let title, species, habitat, region, photos, clearPhotos;
    if (!isReply) {
      title = field(form,'title',{max:160,required:true});
      title.value = post?.title ?? '';
    }
    const body = field(form,'body',{tag:'textarea',max:isReply ? 1000 : 5000,required:true});
    body.rows = isReply ? 4 : 7;
    body.value = (isReply ? reply : post)?.body ?? '';
    if (!isReply) {
      species = field(form,'species',{tag:'select',choices:Object.entries(communitySpecies).map(([code,item]) => [code,t(item.label)])});
      habitat = field(form,'habitat',{tag:'select',choices:habitatTypes.map(code => [code,label(code)])});
      region = field(form,'region',{max:100});
      species.value = post?.species ?? '';
      habitat.value = post?.habitat ?? '';
      region.value = post?.region ?? '';
      photos = field(form,post?.photo_count ? 'replacePhotos' : 'photos');
      photos.type = 'file';
      photos.accept = 'image/jpeg,image/png,image/webp';
      photos.multiple = true;
      if (post?.photo_count) {
        clearPhotos = field(form,'clearPhotos');
        clearPhotos.type = 'checkbox';
      }
    }
    form.append(node('p',label('privacy')));
    const submit = node('button',label('save'));
    submit.type = 'submit';
    form.append(submit,button(label('cancel'),() => host.replaceChildren()));
    form.onsubmit = event => {
      event.preventDefault();
      void busy(submit,async current => {
        const initialToken = session?.token;
        if (isReply) {
          await rpc('save_reply',{post_key:post.id,reply_key:reply?.id ?? null,reply_body:body.value.trim()});
        } else {
          const files = Array.from(photos.files);
          if (files.length > 3 || files.some(file => file.size > 15*1024*1024) || (files.length && clearPhotos?.checked)) throw new Error('Photo');
          let imageData = clearPhotos?.checked ? [] : null;
          if (files.length) {
            try {
              imageData = [];
              for (const file of files) imageData.push(await encodePhoto(file));
            } catch {
              throw new Error('Photo');
            }
          }
          if (!current() || initialToken !== session?.token) return;
          await rpc('save_post',{post_key:post?.id ?? null,post_title:title.value.trim(),post_body:body.value.trim(),
            species_code:species.value || null,habitat_code:habitat.value || null,coarse_region:region.value.trim(),image_data:imageData});
        }
        if (current()) {
          if (isReply) {
            const replies = host.closest('.experience-thread');
            if (replies) {
              await showThread(replies,post);
              if (current()) status.textContent = label('saved');
              return;
            }
          }
          await refresh();
          status.textContent = label('saved');
        }
      });
    };
    host.replaceChildren(form);
    (title ?? body).focus();
  }

  function itemActions(item,isReply,edit,onRemove) {
    const controls = node('div','','actions');
    if (item.own && access.pro && edit) controls.append(button(label('edit'),edit));
    if (item.own || access.operator) {
      const remove = button(label('remove'),() => {
        if (!confirm(label(isReply ? 'confirmReply' : 'confirmPost'))) return;
        void busy(remove,async current => {
          await rpc('remove',{item_id:item.id,is_reply:isReply});
          if (current()) await onRemove();
        });
      });
      controls.append(remove);
    }
    if (session && !item.own && edit) {
      const flag = button(label('flag'),() => void busy(flag,async current => {
        await rpc('flag',{item_id:item.id,is_reply:isReply});
        if (current()) {
          status.textContent = label('flagged');
          flag.remove();
        }
      }));
      controls.append(flag);
    }
    return controls;
  }

  async function appendPage(host,name,parameters,dateKey,idKey,render,current) {
    const page = await rpc(name,parameters);
    if (!current()) return;
    const shown = page.slice(0,20);
    if (!shown.length && !host.childElementCount) host.append(node('p',label('empty')));
    host.append(...shown.map(render));
    if (page.length > shown.length) {
      const last = shown.at(-1);
      const more = button(label('more'),() => {
        more.remove();
        void busy(more,async next => {
          try {
            await appendPage(host,name,{...parameters,[dateKey]:last.created_at,[idKey]:last.id},dateKey,idKey,render,next);
          } catch (error) {
            if (next()) host.append(more);
            throw error;
          }
        });
      });
      host.append(more);
    }
  }

  async function showThread(host,post) {
    const run = generation;
    const current = () => run === generation;
    const replies = node('div');
    const compose = node('div');
    const replyButton = button(label('reply'),() => editor(compose,post,null));
    const reload = () => showThread(host,post);
    await appendPage(replies,'thread',{post_key:post.id},'after_date','after_id',reply => {
      const editHost = node('div');
      return card(label('reply')+' · '+displayDate(reply.created_at),node('p',reply.body,'experience-text'),
        itemActions(reply,true,() => editor(editHost,post,reply),reload),editHost);
    },current);
    if (current()) host.replaceChildren(replies,...(access.pro ? [replyButton,compose] : []));
  }

  function postPhotos(post) {
    const photos = node('div');
    if (!post.photo_count) return photos;
    const show = button(label('showPhotos'),() => void busy(show,async current => {
      const images = await rpc('photos',{post_key:post.id});
      if (current()) photos.replaceChildren(images?.length ? gallery(images.map(image => 'data:image/png;base64,'+image.replace(/\s/g,'')),post.title) : node('p',label('empty')));
    }));
    photos.append(show);
    return photos;
  }

  function postCard(post) {
    const editHost = node('div');
    const thread = node('div','','experience-thread');
    const metadata = [label('personal'),displayDate(post.created_at),communitySpecies[post.species] && t(communitySpecies[post.species].label),
      post.habitat && label(post.habitat),post.region].filter(Boolean);
    const showReplies = button(label('showReplies'),() => void busy(showReplies,async current => {
      await showThread(thread,post);
      if (current()) showReplies.remove();
    }));
    return card(post.title,node('p',metadata.join(' · ')),node('p',post.body,'experience-text'),postPhotos(post),
      itemActions(post,false,() => editor(editHost,post),refresh),editHost,showReplies,thread);
  }

  async function refresh() {
    const run = ++generation;
    const current = () => run === generation;
    session = getSession();
    access = {};
    output.replaceChildren();
    actions.replaceChildren();
    if (!communityEnabled) {
      status.textContent = t('community.disabled');
      return;
    }
    status.textContent = label('loading');
    try {
      const permissions = session ? await rpc('access') : {};
      if (!current()) return;
      access = permissions;
      if (access.pro) {
        const compose = node('div');
        actions.append(button(label('create'),() => editor(compose,null)),compose);
      } else {
        actions.append(node('p',label('pro')));
        if (!session) actions.append(signInLink);
      }
      if (access.operator) {
        const queue = node('div');
        const load = button(label('moderation'),() => void busy(load,async active => {
          const flags = await rpc('moderation');
          if (active()) queue.replaceChildren(...(flags.length ? flags.map(item => card(item.title,
            node('p',label(item.is_reply ? 'reply' : 'flaggedPost')),node('p',item.body,'experience-text'),postPhotos(item),
            itemActions(item,item.is_reply,null,async () => {
              await refresh();
              if (access.operator) actions.querySelector('[data-moderation]')?.click();
            }))) : [node('p',label('empty'))]));
        }));
        load.dataset.moderation = '';
        actions.append(load,queue);
      }
      await appendPage(output,'feed',{},'before_date','before_id',postCard,current);
      if (current()) status.textContent = '';
    } catch {
      if (current()) status.textContent = label('error');
    }
  }

  refreshButton.hidden = !communityEnabled;
  refreshButton.onclick = refresh;
  return refresh;
}
