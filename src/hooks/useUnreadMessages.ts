import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { timed } from '@/lib/query-timing';
import { useAfterFeedVisible } from '@/lib/feed-ready';
import { useAuth } from '@/contexts/AuthContext';

export function useUnreadMessages() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const afterFeed = useAfterFeedVisible();

  const { data } = useQuery({
    queryKey: ['unread-messages', user?.id],
    enabled: !!user && afterFeed,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    queryFn: async () => {
      const { count } = await timed('useUnreadMessages messages.count', supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('receiver_id', user!.id)
        .eq('read', false));
      return count || 0;
    },
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`unread-messages-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${user.id}`,
      }, () => {
        qc.invalidateQueries({ queryKey: ['unread-messages', user.id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, qc]);

  return data ?? 0;
}
