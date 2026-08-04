// services/supabaseClient.js
const { createClient } = require('@supabase/supabase-js');

function getSupabaseClient() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_KEY;
    
    if (!supabaseUrl || !supabaseKey) {
        throw new Error('SUPABASE_URL and SUPABASE_KEY must be set in your .env file');
    }
    
    return createClient(supabaseUrl, supabaseKey);
}

module.exports = { getSupabaseClient };