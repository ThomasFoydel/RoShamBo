import { Button, Typography } from '@mui/material'

const FriendRequest = ({ props: { request, reject, accept, classes } }) => (
  <div className={classes.friendRequest}>
    <Typography className={classes.name}>{request.sender.name}</Typography>
    <div className={classes.actions}>
      <Button className={classes.acceptBtn} onClick={() => accept(request._id)}>
        Accept
      </Button>
      <Button className={classes.rejectBtn} onClick={reject}>
        Reject
      </Button>
    </div>
  </div>
)

export default FriendRequest
