// Puts each reading-plan reader on the church's list in Planning Center People.
//
// For each reader not yet sent: find them in Planning Center by email (or add them as someone new),
// then check the box on the "Reading plan" field. The List built on that box then holds every reader.
//
// Started by the database (see supabase/planning-center-schedule.sql) with the x-run-key header.
// Send {"look": true} to see what it would do without changing anything.
//
// Secrets (Supabase > Edge Functions > Secrets): PCO_APP_ID and PCO_SECRET, from a Planning Center
// personal access token. Optional: PCO_FIELD (default "Reading plan"), PCO_OPTION (default
// "One Story 2027") and PCO_LIST (default "One Story 2027 readers").
import {createClient} from 'npm:@supabase/supabase-js@2';

const API = 'https://api.planningcenteronline.com/people/v2';
const FIELD = Deno.env.get('PCO_FIELD') || 'Reading plan';
const OPTION = Deno.env.get('PCO_OPTION') || 'One Story 2027';
const LIST = Deno.env.get('PCO_LIST') || 'One Story 2027 readers';
const BATCH = 25;

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const auth = 'Basic ' + btoa(`${Deno.env.get('PCO_APP_ID') || ''}:${Deno.env.get('PCO_SECRET') || ''}`);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body, null, 2), {status, headers: {'Content-Type': 'application/json'}});
const low = (s = '') => s.trim().toLowerCase();

type Res = {id: string; type: string; attributes: Record<string, any>; relationships?: Record<string, any>};
type Doc = {data: Res | Res[]; included?: Res[]; links?: {next?: string}};

// One call to Planning Center. Waits and tries again when it says to slow down.
async function pco(path: string, init: {method?: string; body?: unknown} = {}): Promise<Doc> {
  for (let i = 0; ; i++) {
    const r = await fetch(path.startsWith('http') ? path : API + path, {
      method: init.method || 'GET',
      headers: {Authorization: auth, 'Content-Type': 'application/json'},
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if (r.status === 429 && i < 5) { await sleep((Number(r.headers.get('Retry-After')) || 20) * 1000); continue; }
    const text = await r.text();
    if (!r.ok) throw new Error(`Planning Center said ${r.status} to ${init.method || 'GET'} ${path.replace(API, '')}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {data: []};
  }
}
const list = (d: Doc) => (Array.isArray(d.data) ? d.data : [d.data]);

async function all(path: string): Promise<Res[]> {
  const out: Res[] = [];
  for (let next: string | undefined = path; next; ) { const d = await pco(next); out.push(...list(d)); next = d.links?.next; }
  return out;
}

// The reader's Planning Center person, by email. When a household shares one email, the one whose first name matches.
async function find(email: string, name: string): Promise<Res | null> {
  const d = await pco(`/people?where[search_name_or_email]=${encodeURIComponent(email)}&include=emails&per_page=25`);
  const mine = new Set((d.included || []).filter(e => e.type === 'Email' && low(e.attributes.address) === low(email)).map(e => e.id));
  const people = list(d).filter(p => (p.relationships?.emails?.data || []).some((e: {id: string}) => mine.has(e.id)));
  if (people.length < 2) return people[0] || null;
  const first = low(name).split(/\s+/)[0];
  return people.find(p => [p.attributes.first_name, p.attributes.nickname, p.attributes.given_name].some(n => low(n) === first)) || people[0];
}

async function add(email: string, name: string): Promise<Res> {
  const words = name.trim().split(/\s+/), last = words.length > 1 ? words.pop()! : '';
  const person = list(await pco('/people', {method: 'POST', body: {data: {type: 'Person', attributes: {first_name: words.join(' '), last_name: last}}}}))[0];
  await pco(`/people/${person.id}/emails`, {method: 'POST', body: {data: {type: 'Email', attributes: {address: email.trim(), location: 'Home', primary: true}}}});
  return person;
}

async function check(personId: string, fieldId: string) {
  const have = await pco(`/people/${personId}/field_data?where[field_definition_id]=${fieldId}&per_page=100`);
  if (list(have).some(f => f.attributes.value === OPTION)) return;
  await pco(`/people/${personId}/field_data`, {method: 'POST', body: {data: {type: 'FieldDatum', attributes: {field_definition_id: fieldId, value: OPTION}}}});
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json({error: 'POST only'}, 405);
  const {data: ok} = await db.rpc('planning_center_key_ok', {p_key: req.headers.get('x-run-key') || ''});
  if (!ok) return json({error: 'Not allowed'}, 401);
  const body = await req.json().catch(() => ({}));
  const look = body.look === true;

  if (!Deno.env.get('PCO_APP_ID') || !Deno.env.get('PCO_SECRET')) return json({ready: false, why: 'Add the PCO_APP_ID and PCO_SECRET secrets.'});
  let field: Res | undefined, listId: string | undefined;
  try {
    field = (await all('/field_definitions?per_page=100')).find(f => low(f.attributes.name) === low(FIELD));
    listId = list(await pco(`/lists?where[name]=${encodeURIComponent(LIST)}`))[0]?.id;
  } catch (e) { return json({ready: false, why: String(e)}); }
  if (!field) return json({ready: false, why: `Planning Center People has no field named "${FIELD}".`});

  const {data: readers, error} = await db.rpc('planning_center_take', {p_limit: BATCH, p_look: look});
  if (error) return json({error: error.message}, 500);
  const report: {matched: string[]; added: string[]; failed: string[]} = {matched: [], added: [], failed: []};

  for (const r of readers as {member_id: string; name: string; email: string}[]) {
    try {
      let person = await find(r.email, r.name);
      const how = person ? 'matched' : 'added';
      if (look) { report[how].push(person ? `${r.name} → ${person.attributes.name}` : r.name); continue; }
      person ||= await add(r.email, r.name);
      await check(person.id, field.id);
      await db.rpc('planning_center_done', {p_member: r.member_id, p_person: person.id, p_how: how, p_error: null});
      report[how].push(how === 'matched' ? `${r.name} → ${person.attributes.name}` : r.name);
    } catch (e) {
      report.failed.push(`${r.name}: ${e}`);
      if (!look) await db.rpc('planning_center_done', {p_member: r.member_id, p_person: null, p_how: null, p_error: String(e).slice(0, 500)});
    }
  }

  if (!look && listId && (report.matched.length || report.added.length)) await pco(`/lists/${listId}/run`, {method: 'POST'}).catch(() => {});
  if (!look && readers.length === BATCH) await db.rpc('planning_center_run');   // more waiting: go again
  return json({ready: true, look, list: listId ? LIST : `No list named "${LIST}" yet`, ...report});
});
