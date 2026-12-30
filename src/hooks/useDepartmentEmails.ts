import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Campus } from '../types';

export function useDepartmentEmails(campus: Campus, enabled = true) {
  return useQuery({
    queryKey: ['department-emails', campus],
    queryFn: async (): Promise<Record<string, string[]>> => {
      const { data, error } = await supabase
        .from('department_contacts')
        .select('department_id, email')
        .eq('campus', campus)
        .eq('is_active', true)
        .order('sort_order');
      if (error) throw error;
      const emails: Record<string, string[]> = {};
      for (const contact of data ?? []) {
        (emails[contact.department_id] ??= []).push(contact.email);
      }
      return emails;
    },
    staleTime: 1000 * 60 * 5,
    enabled
  });
}
