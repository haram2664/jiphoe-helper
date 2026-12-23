-- pg_cron, pg_net, Vault. Only the dedicated one-way sync credential is used.
do $$
declare
  regions text[] := array['seoul','gw','north','gb','dg','jn','topics'];
  i int;
begin
  for i in 1..array_length(regions,1) loop
    perform cron.schedule('cc-police-hourly-' || regions[i], ((i-1)*3+2)::text || ' * * * *', format($task$
      select net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type','application/json','x-sync-key',decrypted_secret),
        body := '{}'::jsonb, timeout_milliseconds := 110000
      ) from vault.decrypted_secrets where name = 'cc_police_sync_v1';
    $task$, 'https://candlecollect.baze.cloud/api/police-sync/' || regions[i]));
  end loop;
end $$;
