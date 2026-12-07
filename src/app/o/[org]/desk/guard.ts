import { notFound } from 'next/navigation';
import type { Actor } from '@/lib/desk/lifecycle';
import { mayView } from './ui';

/** A desk page for these roles only: anyone else gets notFound, the same answer as a page that does not exist. */
export function requireDeskRole(who: Actor, page: Parameters<typeof mayView>[1]) {
  if (!mayView(who, page)) notFound();
}
