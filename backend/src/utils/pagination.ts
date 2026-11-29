export interface PaginationQuery {
  page?: string | number;
  limit?: string | number;
  sortBy?: string;
  sortOrder?: string;
  search?: string;
}

export interface ParsedPagination {
  page: number;
  limit: number;
  skip: number;
  sort: Record<string, 1 | -1>;
  search: string;
}

export const parsePagination = (
  query: PaginationQuery,
  allowedSortFields: string[] = ['createdAt'],
  defaultSortField = 'createdAt'
): ParsedPagination => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;
  const sortField =
    query.sortBy && allowedSortFields.includes(query.sortBy) ? query.sortBy : defaultSortField;
  const sortDir: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;
  const search = typeof query.search === 'string' ? query.search.trim() : '';

  return {
    page,
    limit,
    skip,
    sort: { [sortField]: sortDir },
    search
  };
};
