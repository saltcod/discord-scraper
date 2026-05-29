/// <reference types="node" />
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

(async () => {
  const { data, error } = await c
    .from('community_activities')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(3);
  if (error) throw error;
  console.log(JSON.stringify(data, null, 2));
})();
