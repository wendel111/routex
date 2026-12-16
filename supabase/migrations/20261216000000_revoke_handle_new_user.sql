-- handle_new_user é SECURITY DEFINER e só deve rodar pelo trigger em auth.users.
-- Remove a permissão de execução via API (/rest/v1/rpc/handle_new_user).
-- O trigger continua funcionando: triggers não dependem de EXECUTE do papel que dispara.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
