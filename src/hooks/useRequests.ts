import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { isArchiveSchemaMissing } from '../lib/archive';
import { activeRequestCounts } from '../lib/requestAlerts';
import type { DepartmentRequest } from '../types';

export interface RequestFilters {
  search?: string;
  departmentId?: string;
  status?: string;
  priority?: string;
  dateFrom?: string;
  dateTo?: string;
  campus?: string;
}

export function useRequests(filters: RequestFilters = {}) {
  return useQuery({
    queryKey: ['requests', filters],
    queryFn: async (): Promise<DepartmentRequest[]> => {
      const build = (hideArchived: boolean) => {
        let query = supabase
          .from('department_requests')
          .select('*')
          .is('deleted_at', null)
          .order('request_date', { ascending: false });
        // Archived requests live in the Archive folder, out of every working list
        if (hideArchived) query = query.is('archived_at', null);

        if (filters.search) {
          const s = filters.search.replace(/[%,()]/g, ' ').trim();
          if (s) query = query.or(`title.ilike.%${s}%,reference.ilike.%${s}%,location.ilike.%${s}%`);
        }
        if (filters.departmentId) query = query.eq('department_id', filters.departmentId);
        if (filters.campus) query = query.eq('campus', filters.campus);
        if (filters.status) query = query.eq('status', filters.status);
        if (filters.priority) query = query.eq('priority', filters.priority);
        if (filters.dateFrom) query = query.gte('request_date', filters.dateFrom);
        if (filters.dateTo) query = query.lte('request_date', filters.dateTo);
        return query;
      };

      let { data, error } = await build(true);
      // Until the archive migration runs there is no archived_at, and nothing is archived
      if (isArchiveSchemaMissing(error)) ({ data, error } = await build(false));
      if (error) throw error;
      return (data ?? []) as DepartmentRequest[];
    }
  });
}

/**
 * Every reading holds both campuses. After a switch the last one gives the new
 * number at once, so the reminder does not blink, while it is read again.
 */
export function useActiveRequestCounts(campus?: string) {
  return useQuery({
    queryKey: ['requests', 'active-counts', campus ?? 'all'],
    // Written here, not keepPreviousData: that one keeps the number of the campus
    // in between when somebody switches twice before the answer is there.
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const build = (hideArchived: boolean) => {
        const query = supabase.from('department_requests')
          .select('department_id, status, campus')
          .is('deleted_at', null)
          .not('status', 'in', '(completed,cancelled)');
        return hideArchived ? query.is('archived_at', null) : query;
      };
      let { data, error } = await build(true);
      // Before the archive migration there is no archived_at and nothing is archived.
      if (isArchiveSchemaMissing(error)) ({ data, error } = await build(false));
      if (error) throw error;
      return data ?? [];
    },
    select: (open) => activeRequestCounts(open, campus)
  });
}

export function useRequest(id: string | undefined) {
  return useQuery({
    queryKey: ['requests', 'detail', id],
    enabled: !!id,
    queryFn: async (): Promise<DepartmentRequest | null> => {
      const { data, error } = await supabase
        .from('department_requests')
        .select('*')
        .eq('id', id!)
        .is('deleted_at', null)
        .single();
      if (error) throw error;
      return data as DepartmentRequest;
    }
  });
}

export type RequestInput = Partial<Omit<DepartmentRequest, 'id' | 'created_at' | 'updated_at' | 'deleted_at'>>;

export function useRequestMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['requests'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['archive'] });
  };

  const createRequest = useMutation({
    mutationFn: async (input: RequestInput): Promise<DepartmentRequest> => {
      const { data, error } = await supabase.from('department_requests').insert(input).select().single();
      if (error) throw error;
      return data as DepartmentRequest;
    },
    onSuccess: invalidate
  });

  const updateRequest = useMutation({
    mutationFn: async ({ id, ...input }: RequestInput & { id: string }): Promise<DepartmentRequest> => {
      const { data, error } = await supabase
        .from('department_requests')
        .update(input)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data as DepartmentRequest;
    },
    onSuccess: invalidate
  });

  const deleteRequest = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('department_requests')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate
  });

  return { createRequest, updateRequest, deleteRequest };
}
