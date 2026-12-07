'use server';
import { z } from 'zod';
import { orgAction, ref } from '@/core/authz/action';
import { append, submit } from '@/app/desk/store';

// One action per lifecycle event (PHASE-2-PLAN 2.7). The template floor is checked by the guard (membership) and by the
// store's desk identity (PRD 12); who may send what is the engine's table, and its answer is recorded as the event's
// code. Payload fields are optional on purpose: the engine is the one validator (Phase 2 decision 4), so an empty
// reason is recorded as MISSING_FIELD rather than refused before it reaches the log (CLAUDE.md rule 5).

const text = z.string().max(4000).optional();
const word = z.string().max(100).optional();
const requestId = ref('request');

const event = (name: string, shape: z.ZodRawShape) =>
  orgAction(null, z.object({ requestId, ...shape }), (ctx, i) => {
    const { requestId: id, ...payload } = i as { requestId: string } & Record<string, unknown>;
    return append(ctx, id, { name, payload });
  });

export const submitRequest = orgAction(null, z.object({ type: word, values: z.record(z.string(), z.unknown()) }), (ctx, i) => submit(ctx, i));

export const requestInfo = event('request_info', { question: text });
export const provideInfo = event('provide_info', {});
export const acceptRequest = event('accept', { queue: word, size: word, priority: word });
export const declineRequest = event('decline', { reason: text });
export const returnToQueue = event('return_to_queue', {});
export const askRequester = event('ask_requester', { question: text });
export const requesterReply = event('requester_reply', {});
export const deliverRequest = event('deliver', {});
export const acceptDelivery = event('accept_delivery', {});
export const reopenRequest = event('reopen', { reason: text });
export const cancelRequest = event('cancel', { reason: text });
export const setPriority = event('set_priority', { priority: word });
export const rerouteRequest = event('reroute', { queue: word });
export const resizeRequest = event('resize', { size: word });

// `start` names the person who will do the work: a member of this org, whose desk identity the store copies in.
export const startRequest = orgAction(null, z.object({ requestId, assignee: ref('member') }), (ctx, i) =>
  append(ctx, i.requestId, { name: 'start', payload: {}, assignee: i.assignee }),
);
