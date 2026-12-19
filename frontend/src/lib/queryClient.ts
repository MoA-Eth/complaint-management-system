import { MutationCache, QueryCache, QueryClient, type DefaultOptions } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { ME_KEY } from '@/api/keys';

/**
 * When any staff request finds the session has ended (idle timeout, signed out elsewhere, account
 * disabled), forget the signed-in user; the staff layout then shows the sign-in page.
 */
function onSessionEnded(client: QueryClient) {
  return (error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHENTICATED') {
      client.setQueryData(ME_KEY, null);
    }
  };
}

export function createQueryClient(defaultOptions?: DefaultOptions): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: (error) => onSessionEnded(client)(error) }),
    mutationCache: new MutationCache({ onError: (error) => onSessionEnded(client)(error) }),
    defaultOptions: defaultOptions ?? {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Retrying cannot fix a 4xx answer.
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
      },
    },
  });
  return client;
}

export const queryClient = createQueryClient();
