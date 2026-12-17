import { queryOptions } from '@tanstack/react-query';
import { getPublishedResources } from './resourceCatalog.functions';
export const resourceCatalogOptions = queryOptions({queryKey:['published-resources'],queryFn:()=>getPublishedResources(),staleTime:60000});