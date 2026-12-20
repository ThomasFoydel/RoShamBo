import { Pagination as MuiPagination } from '@mui/material'

const AppPagination = ({ count, page, onChange, className }) => {
  if (count <= 1) return null

  return (
    <div className={className}>
      <MuiPagination
        count={count}
        page={page}
        onChange={(_, value) => onChange(value)}
        color="primary"
        shape="rounded"
        sx={{
          '& .MuiPaginationItem-root': {
            color: 'text.primary',
          },
          '& .MuiPaginationItem-root.Mui-selected': {
            color: 'primary.contrastText',
          },
        }}
      />
    </div>
  )
}

export default AppPagination
