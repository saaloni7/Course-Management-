import { Box, Skeleton } from "@mui/material";

interface Props {
  rows?: number;
  height?: number;
}

export function LoadingSkeleton({ rows = 4, height = 24 }: Props) {
  return (
    <Box className="flex flex-col gap-3 w-full" data-testid="loading-skeleton">
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} variant="rounded" height={height} />
      ))}
    </Box>
  );
}

export function CardSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <Skeleton key={idx} variant="rounded" height={180} />
      ))}
    </div>
  );
}
