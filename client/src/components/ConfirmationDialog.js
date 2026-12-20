import { useEffect, useState } from 'react'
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
  confirmColor = 'error',
  onConfirm,
  onClose,
}) => {
  const [displayContent, setDisplayContent] = useState({
    title,
    message,
    confirmText,
  })

  useEffect(() => {
    if (open) {
      setDisplayContent({ title, message, confirmText })
    }
  }, [open, title, message, confirmText])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      TransitionProps={{
        onExited: () => setDisplayContent({}),
      }}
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
      <DialogTitle sx={{ fontWeight: 'bold' }}>
        {displayContent.title}
      </DialogTitle>

      <DialogContent>
        <Typography>{displayContent.message}</Typography>
      </DialogContent>

      <DialogActions sx={{ padding: '1rem 1.5rem' }}>
        <Button onClick={onClose} sx={{ color: '#555' }}>
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          color={confirmColor}
          autoFocus
        >
          {displayContent.confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ConfirmationDialog
