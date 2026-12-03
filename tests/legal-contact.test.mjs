import test from 'node:test';
import assert from 'node:assert/strict';
import {contactMailto} from '../legal-contact.js';

test('contact prepares an email with encoded fields and no injected recipients', () => {
  const recipient='mailto:operator@example.invalid';
  const fields=new URLSearchParams({name:'Änne',email:'anna@example.invalid',subject:'Frage\r\n&bcc=other@example.invalid',message:'Erste Zeile\nZweite Zeile'});
  const result=new URL(contactMailto(recipient,fields));
  assert.equal(result.pathname,'operator@example.invalid');
  assert.equal(result.searchParams.get('subject'),'MorelScout: Frage  &bcc=other@example.invalid');
  assert.equal(result.searchParams.has('bcc'),false);
  assert.match(result.searchParams.get('body'),/Änne\r\nE-Mail: anna@example.invalid\r\n\r\nErste Zeile\nZweite Zeile/);
});
