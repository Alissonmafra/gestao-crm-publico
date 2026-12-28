REVOKE ALL ON FUNCTION public.can_use_team_chat() FROM anon;
REVOKE ALL ON FUNCTION public.is_chat_participant(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.bump_chat_conversation() FROM anon, public;
REVOKE ALL ON FUNCTION public.get_or_create_direct_chat(uuid) FROM anon, public;
REVOKE ALL ON FUNCTION public.list_chat_members() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.get_or_create_direct_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_chat_members() TO authenticated;