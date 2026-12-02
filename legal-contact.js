export function contactMailto(recipient, fields) {
  const subject = String(fields.get('subject') ?? '').replace(/[\r\n]/g,' ');
  const body = [
    'Name: '+String(fields.get('name') ?? ''),
    'E-Mail: '+String(fields.get('email') ?? ''),
    '',
    String(fields.get('message') ?? ''),
  ].join('\r\n');
  return recipient+'?subject='+encodeURIComponent('MorelScout: '+subject)+'&body='+encodeURIComponent(body);
}
