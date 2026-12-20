import { ArrowForward, Casino, Computer, People } from '@mui/icons-material'
import { Grid, Typography } from '@mui/material'
import useClasses from 'customHooks/useClasses'
import { Link } from 'react-router-dom'

const styles = (theme) => ({
  battlePage: {
    width: '90%',
    maxWidth: '1100px',
    margin: '3rem auto',
  },
  heading: {
    textAlign: 'center',
    marginBottom: '2.5rem',
  },
  title: {
    fontWeight: 'bold',
    color: theme.palette.primary.main,
    marginTop: '3.5rem',
    marginBottom: '.75rem',
  },
  subtitle: {
    display: 'inline-block',
    padding: '.5rem 1rem',
    borderRadius: '6px',
    color: theme.palette.primary.dark,
    backgroundColor: '#fff',
  },
  options: {
    justifyContent: 'center',
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    boxSizing: 'border-box',
    width: '100%',
    height: '280px',
    padding: '2rem 1.5rem',
    textDecoration: 'none',
    textAlign: 'center',
    color: theme.palette.text.primary,
    backgroundColor: '#fff',
    border: '2px solid transparent',
    borderRadius: '12px',
    boxShadow: theme.shadows[3],
    transition: 'transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease',
    '&:hover': {
      transform: 'translateY(-7px)',
      boxShadow: `0 12px 28px ${theme.palette.primary.dark}55`,
      borderColor: theme.palette.primary.dark,
      backgroundColor: '#fff',
      '& $iconContainer': {
        backgroundColor: theme.palette.primary.dark,
        color: theme.palette.primary.contrastText,
        transform: 'scale(1.08)',
      },
      '& $cardTitle': {
        color: theme.palette.primary.dark,
      },
      '& > svg:last-child': {
        opacity: 1,
      },
    },
    '&:focus-visible': {
      outline: `3px solid ${theme.palette.primary.dark}`,
      outlineOffset: '3px',
    },
  },
  iconContainer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '85px',
    height: '85px',
    flexShrink: 0,
    marginBottom: '1.5rem',
    borderRadius: '50%',
    color: theme.palette.primary.dark,
    backgroundColor: theme.palette.action.hover,
    transition: 'all 0.25s ease',
  },
  icon: {
    fontSize: '3rem',
  },
  cardTitle: {
    fontSize: 'clamp(1rem, 2vw, 1.5rem)',
    fontWeight: 'bold',
    whiteSpace: 'nowrap',
    maxWidth: '100%',
    color: theme.palette.primary.dark,
    transition: 'color 0.25s ease',
    marginBottom: '.5rem',
  },
  description: {
    color: '#555',
    lineHeight: 1.6,
    width: '100%',
    maxWidth: '240px',
    height: '52px',
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  arrow: {
    position: 'absolute',
    bottom: '1.25rem',
    right: '1.25rem',
    color: theme.palette.primary.dark,
    opacity: 0.5,
    transition: 'opacity 0.25s ease',
  },
})

const Battle = () => {
  const classes = useClasses(styles)

  const options = [
    {
      link: 'friends',
      title: 'Play with Friends',
      description: 'Challenge someone on your friends list to a match.',
      icon: People,
    },
    {
      link: 'random',
      title: 'Random Opponent',
      description: 'Find another player online and see who comes out on top.',
      icon: Casino,
    },
    {
      link: 'computer',
      title: 'Play Computer',
      description: 'Practice your strategy against the computer.',
      icon: Computer,
    },
  ]

  return (
    <div className={classes.battlePage}>
      <div className={classes.heading}>
        <Typography variant="h4" className={classes.title}>
          Choose Your Battle
        </Typography>
        <Typography className={classes.subtitle}>
          Pick an opponent and get ready to play.
        </Typography>
      </div>

      <Grid container spacing={3} className={classes.options}>
        {options.map(({ link, title, description, icon: Icon }) => (
          <Grid item xs={12} sm={6} md={4} key={link}>
            <Link to={`/battle/${link}`} className={classes.card}>
              <div className={classes.iconContainer}>
                <Icon className={classes.icon} />
              </div>
              <Typography className={classes.cardTitle}>{title}</Typography>
              <Typography className={classes.description}>{description}</Typography>
              <ArrowForward className={classes.arrow} />
            </Link>
          </Grid>
        ))}
      </Grid>
    </div>
  )
}

export default Battle
