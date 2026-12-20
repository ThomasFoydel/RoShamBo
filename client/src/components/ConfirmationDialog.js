import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'

const ConfirmationDialog = ({
  open,
  title,
  message,
  confirmText = 'Confirm',
  onConfirm,
  onClose,
}) => (
  <Dialog
    open={open}
    onClose={onClose}
    fullWidth
    maxWidth="xs"
    PaperProps={{
      sx: {
        borderRadius: 2,
        backgroundColor: '#eee',
        color: '#003f85',
      },
    }}
  >
    <DialogTitle sx={{ fontWeight: 'bold' }}>{title}</DialogTitle>

    <DialogContent>
      <Typography>{message}</Typography>
    </DialogContent>

    <DialogActions sx={{ padding: '1rem 1.5rem' }}>
      <Button onClick={onClose} sx={{ color: '#555' }}>
        Cancel
      </Button>
      <Button
        onClick={onConfirm}
        variant="contained"
        color="error"
        autoFocus
      >
        {confirmText}
      </Button>
    </DialogActions>
  </Dialog>
)

export default ConfirmationDialog
