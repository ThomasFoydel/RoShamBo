import styled from '@emotion/styled'
import { Menu as MenuIcon } from '@mui/icons-material'
import {
  AppBar,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  SwipeableDrawer,
  Tab,
  Tabs,
  Toolbar,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import useScrollTrigger from '@mui/material/useScrollTrigger'
import logo from 'assets/images/roshambo.svg'
import { CTX } from 'context/Store'
import useClasses from 'customHooks/useClasses'
import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

function ElevationScroll({ children }) {
  const trigger = useScrollTrigger({
    disableHysteresis: true,
    threshold: 0,
  })
  return React.cloneElement(children, {
    elevation: trigger ? 4 : 0,
  })
}

const ToolBarMargin = styled('div')(({ theme }) => ({
  ...theme.mixins.toolbar,
  marginBottom: '3em',
  [theme.breakpoints.down('lg')]: {
    marginBottom: '1.5em',
  },
  [theme.breakpoints.down('md')]: {
    marginBottom: '0.5em',
  },
}))

const NavButton = styled(Button)(({ theme }) => ({
  ...theme.typography.loginLink,
  margin: '10px',
  height: '45px',
  whiteSpace: 'nowrap',
  borderRadius: '50px',
}))

const NavBarTab = styled(Tab)(({ theme }) => ({
  ...theme.typography.tab,
  minWidth: 10,
  opacity: 0.8,
  color: 'white',
  '&:hover': {
    opacity: 1,
  },
}))

const Logo = styled('img')(({ theme }) => ({
  height: '7rem',
  [theme.breakpoints.down('lg')]: {
    height: '5.5rem',
  },
  [theme.breakpoints.down('md')]: {
    height: '4.5rem',
  },
  [theme.breakpoints.down('sm')]: {
    height: '4.1rem',
  },
}))

const styles = (theme) => ({
  tabContainer: {
    marginLeft: 'auto',
    '.Mui-selected': {
      opacity: 1,
      color: 'white',
    },
  },
  button: {
    ...theme.typography.loginLink,
    height: '45px',
    borderRadius: '50px',
  },
  authBtn: {
    background: theme.palette.secondary.main,
    '&:hover': {
      background: theme.palette.secondary.dark,
    },
  },
  logoContainer: {
    padding: 0,
    '&:hover': {
      backgroundColor: 'transparent',
    },
  },
  menuItem: {
    ...theme.typography.tab,
    opacity: 0.7,
    '&:hover': {
      opacity: 1,
    },
  },
  drawerIconContainer: {
    marginLeft: 'auto',
    '&:hover': {
      backgroundColor: 'transparent',
    },
  },
  drawerIcon: {
    width: '50px',
    height: '50px',
    [theme.breakpoints.down('sm')]: {
      width: '40px',
      height: '40px',
    },
  },
  drawer: {
    width: '200px',
    backgroundColor: theme.palette.common.blue,
  },
  drawerItemText: {
    ...theme.typography.tab,
    opacity: 0.7,
    color: 'white',
    paddingLeft: '0',
    textAlign: 'center',
  },
  drawerItem: {
    '&:hover': {
      '.MuiListItemText-root': {
        opacity: 1,
      },
    },
  },
  drawerAuthLink: {
    cursor: 'pointer',
    backgroundColor: theme.palette.secondary.main,
    '&:hover': {
      backgroundColor: theme.palette.secondary.dark,
      '.MuiListItemText-root': {
        opacity: 1,
      },
    },
  },
  drawerItemSelected: {
    background: theme.palette.primary.dark,
    '& .MuiListItemText-root': {
      opacity: 1,
    },
  },
  appbar: {
    zIndex: theme.zIndex.appBar,
  },
  logout: {
    opacity: '0.5',
    '&:hover': {
      opacity: '1',
    },
  },
})

export default function Header() {
  const [{ isLoggedIn, user }, updateState] = useContext(CTX)
  const { id } = user
  const [openDrawer, setOpenDrawer] = useState(false)
  const [currentActiveIndex, setCurrentTabIndex] = useState(0)

  const theme = useTheme()
  const classes = useClasses(styles)
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const matches = useMediaQuery(theme.breakpoints.down('md'))

  const routes = useMemo(
    () => [
      { name: 'Home', link: '/', activeIndex: 0 },
      { name: 'Battle', link: '/battle', activeIndex: 1, auth: true },
      { name: 'Profile', link: `/profile/${id}`, activeIndex: 2, auth: true },
      { name: 'Messages', link: '/messages', activeIndex: 3, auth: true },
      { name: 'Forum', link: '/forum', activeIndex: isLoggedIn ? 4 : 1 },
    ],
    [id, isLoggedIn]
  )

  const handleChange = (_, newValue) => setCurrentTabIndex(newValue)

  const openModal = () => updateState({ type: 'AUTH_MODAL', payload: true })

  useEffect(() => {
    const currentRoute = routes.find((route) => window.location.pathname === route.link)
    if (currentRoute && currentActiveIndex !== currentRoute.activeIndex) {
      setCurrentTabIndex(currentRoute.activeIndex)
    }
  }, [currentActiveIndex, routes])

  const logout = () => updateState({ type: 'LOGOUT' })

  const tabs = (
    <>
      <Tabs
        indicatorColor="primary"
        value={isLoggedIn ? currentActiveIndex : currentActiveIndex === 0 ? 0 : 1}
        onChange={handleChange}
        className={classes.tabContainer}
      >
        {routes.map((route, index) =>
          route.auth && !isLoggedIn ? null : (
            <NavBarTab
              to={route.link}
              component={Link}
              label={route.name}
              key={`${route}${index}`}
              value={route.activeIndex}
            />
          )
        )}
      </Tabs>
      {isLoggedIn ? (
        <NavButton
          color="primary"
          onClick={logout}
          disableElevation
          variant="contained"
          classes={{ root: classes.button }}
          className={`${classes.button} ${classes.logout}`}
        >
          Log out
        </NavButton>
      ) : (
        <NavButton color="secondary" variant="contained" onClick={openModal}>
          Sign In
        </NavButton>
      )}
    </>
  )

  const drawer = (
    <>
      <SwipeableDrawer
        disableDiscovery={iOS}
        open={openDrawer}
        disableBackdropTransition={!iOS}
        onOpen={() => setOpenDrawer(true)}
        classes={{ paper: classes.drawer }}
        ModalProps={{ sx: { zIndex: theme.zIndex.appBar - 1 } }}
        onClose={() => setOpenDrawer(false)}
      >
        <ToolBarMargin />
        <List disablePadding>
          {routes.map((route) =>
            route.auth && !isLoggedIn ? null : (
              <ListItem
                divider
                to={route.link}
                component={Link}
                key={`${route}${route.activeIndex}`}
                onClick={() => {
                  setOpenDrawer(false)
                  setCurrentTabIndex(route.activeIndex)
                }}
                className={
                  currentActiveIndex === route.activeIndex
                    ? classes.drawerItemSelected
                    : classes.drawerItem
                }
              >
                <ListItemText className={classes.drawerItemText} disableTypography>
                  {route.name}
                </ListItemText>
              </ListItem>
            )
          )}
          {isLoggedIn ? (
            <ListItem divider classes={{ root: classes.drawerAuthLink }}>
              <ListItemText disableTypography className={classes.drawerItemText} onClick={logout}>
                Log out
              </ListItemText>
            </ListItem>
          ) : (
            <ListItem
              divider
              onClick={() => {
                openModal()
                setOpenDrawer(false)
                setCurrentTabIndex(5)
              }}
              className={classes.drawerAuthLink}
            >
              <ListItemText className={classes.drawerItemText} disableTypography>
                Sign In
              </ListItemText>
            </ListItem>
          )}
        </List>
      </SwipeableDrawer>
      <IconButton
        disableRipple
        className={classes.drawerIconContainer}
        onClick={() => setOpenDrawer(!openDrawer)}
      >
        <MenuIcon className={classes.drawerIcon} />
      </IconButton>
    </>
  )

  return (
    <>
      <ElevationScroll>
        <AppBar className={classes.appbar}>
          <Toolbar disableGutters>
            <Button
              to="/"
              disableRipple
              component={Link}
              className={classes.logoContainer}
              onClick={() => setCurrentTabIndex(0)}
            >
              <Logo src={logo} alt="three hands logo" />
            </Button>
            {matches ? drawer : tabs}
          </Toolbar>
        </AppBar>
      </ElevationScroll>
      <ToolBarMargin />
    </>
  )
}
