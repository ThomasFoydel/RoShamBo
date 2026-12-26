const onlineBattleStyles = (theme, mode) => {
  const isFriend = mode === 'friend'

  return {
    opponentContainer: {
      [theme.breakpoints.down('md')]: {
        marginBottom: '1rem',
      },
      [theme.breakpoints.down('sm')]: {
        marginBottom: '0',
      },
    },
    playerContainer: {
      display: 'flex',
      maxHeight: '100%',
      minHeight: '100%',
      padding: '0 .4rem',
      flexDirection: 'column',
      justifyContent: 'center',
      background: theme.palette.primary.dark,
      border: `2px solid ${theme.palette.primary.dark}`,
      [theme.breakpoints.down('sm')]: {
        padding: '0',
        border: 'none',
        height: 'inherit',
      },
    },
    videoContainer: {
      display: 'flex',
      minHeight: '80%',
      maxHeight: '80%',
      overflow: 'hidden',
      position: 'relative',
      borderRadius: '3rem 3rem 0 0',
    },
    myVideo: {
      width: '100%',
      display: 'block',
      maxWidth: '100%',
      minHeight: '100%',
      maxHeight: '100%',
      objectFit: 'cover',
    },
    iconLayer: {
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      display: 'flex',
      position: 'absolute',
      justifyContent: 'center',
      transition: 'all 0.3s ease',
    },
    [isFriend ? 'friendChoiceIcon' : 'randoChoiceIcon']: {
      width: '70%',
      opacity: '0.6',
      minWidth: '70%',
      minHeight: '0%',
    },
    myChoiceIcon: {
      width: '70%',
      opacity: '0.6',
      minHeight: '0%',
      transform: 'scaleX(-1)',
    },
    healthbarContainer: {
      ...theme.healthbarContainer,
      width: '100%',
      overflow: 'hidden',
      borderRadius: '0 0 3rem 3rem',
    },
    healthbar: {
      ...theme.healthbar,
      minHeight: '20%',
    },
    playerName: {
      top: '50%',
      left: '50%',
      color: 'white',
      fontSize: '2rem',
      fontWeight: 'bold',
      textAlign: 'center',
      position: 'absolute',
      whiteSpace: 'nowrap',
      letterSpacing: '.2rem',
      transform: 'translateX(-50%) translateY(-50%)',
    },
    controls: {
      right: 0,
      bottom: 0,
      display: 'flex',
      position: 'absolute',
    },
    controlBtn: {
      width: '5.7rem',
      display: 'flex',
      fontWeight: 'bold',
      alignItems: 'center',
      margin: '.2rem .1rem',
      padding: '.1rem .2rem',
      justifyContent: 'space-between',
    },
    messenger: {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
    },
    messages: {
      maxWidth: '100%',
      overflowY: 'auto',
      textAlign: 'left',
      paddingTop: '.4rem',
      background: '#9a3a9b',
      ...(isFriend ? { height: '11rem', scrollBehavior: 'smooth' } : { minHeight: '11rem' }),
    },
    message: {
      lineHeight: '1.3rem',
      margin: '.2rem .1rem',
      padding: '.1rem .2rem',
      background: 'rgba(0,0,0,0.3)',
    },
    dialogSection: {
      color: 'white',
      fontSize: '1rem',
      textAlign: 'center',
      [theme.breakpoints.down('md')]: {
        paddingTop: '3px',
        paddingBottom: '1px',
        paddingLeft: '0.6rem',
        paddingRight: '0.4rem',
      },
      [theme.breakpoints.down('sm')]: {
        padding: '0',
      },
    },
    dialog: {
      height: '100%',
      maxWidth: '100%',
      overflow: 'hidden',
      background: 'purple',
      borderRadius: '1rem',
      [theme.breakpoints.down('md')]: {
        marginTop: '0',
        borderRadius: '3rem',
      },
    },
    ...(!isFriend && {
      dialogTop: {
        height: '9rem',
        [theme.breakpoints.down('md')]: { height: '6rem' },
      },
    }),
    dialogTitle: {
      maxWidth: '100%',
      padding: '0 .2rem',
      fontSize: '1.2rem',
      [theme.breakpoints.down('lg')]: {
        fontSize: '1rem',
      },
      [theme.breakpoints.down('md')]: {
        fontSize: '1.2rem',
        ...(!isFriend && { marginTop: '1.5rem' }),
      },
    },
    chooseMessage: {
      top: '50%',
      width: '100%',
      color: 'white',
      fontSize: '2.5rem',
      textAlign: 'center',
      position: 'absolute',
      transform: 'translateY(-50%)',
    },
    messageInput: {
      width: '100%',
      outline: 'none',
      paddingLeft: '1.8rem',
      padding: '.5rem .2rem',
      [theme.breakpoints.down('md')]: {
        height: '4rem',
        paddingLeft: '2rem',
      },
    },
    [isFriend ? 'friendBattle' : 'randomBattle']: {
      paddingTop: '2rem',
      paddingBottom: '20rem',
      background: theme.palette.primary.dark,
    },
    results: {
      maxWidth: '100%',
      background: 'purple',
      button: {
        width: '6rem',
        margin: '.2rem',
        padding: '.1rem .2rem',
      },
    },
    [isFriend ? 'playAgainBtn' : 'readyBtn']: {
      ...(!isFriend && { marginBottom: '.4rem' }),
      padding: '.2rem .4rem',
    },
    ...(isFriend && {
      friendNotfound: {
        ...theme.centerHorizontal,
        padding: '2rem',
        marginTop: '4rem',
        textAlign: 'center',
        background: theme.palette.primary.dark,
        a: {
          fontWeight: 'bold',
          color: theme.palette.secondary.light,
          '&:hover': { color: theme.palette.secondary.main },
        },
      },
    }),
  }
}

export default onlineBattleStyles
