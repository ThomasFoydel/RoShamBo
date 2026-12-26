import { Close } from '@mui/icons-material'
import { Avatar, Button, Card, Grid, IconButton, TextField, Typography } from '@mui/material'
import axios from 'axios'
import ImageUpload from 'components/ImageUpload/ImageUpload'
import { CTX } from 'context/Store'
import useClasses from 'customHooks/useClasses'
import React, { useContext, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'

const styles = (theme) => ({
  editProfile: {
    position: 'relative',
    width: 'calc(100% - 2rem)',
    maxWidth: '960px',
    margin: '3rem auto',
    padding: '2.5rem 2rem',
    boxSizing: 'border-box',
  },
  closeBtn: {
    position: 'absolute',
    top: '.75rem',
    right: '.75rem',
    zIndex: 1,
    color: theme.palette.primary.main,
  },
  heading: {
    color: theme.palette.primary.main,
    fontSize: '2rem',
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: '.5rem',
  },
  subtitle: {
    textAlign: 'center',
    color: theme.palette.text.secondary,
    marginBottom: '2rem',
  },
  section: {
    padding: '1.5rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '1.25rem',
  },
  profilePic: {
    width: 'clamp(8rem, 18vw, 12rem)',
    height: 'clamp(8rem, 18vw, 12rem)',
    fontSize: '4rem',
    cursor: 'pointer',
  },
  uploadBtn: {
    whiteSpace: 'nowrap',
    color: 'white',
    fontWeight: 'bold',
    background: theme.palette.primary.main,
    '&:hover': {
      background: theme.palette.primary.dark,
    },
  },
  form: {
    width: '100%',
    maxWidth: '420px',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
  },
  submitBtn: {
    color: 'white',
    fontWeight: 'bold',
    background: theme.palette.primary.main,
    '&:hover': {
      background: theme.palette.primary.dark,
    },
  },
})

const EditProfile = () => {
  const [{ user, auth }, updateState] = useContext(CTX)
  const { id, bio, name, profilePic, displayEmail } = user || {}
  const { token } = auth || {}
  const [showProfileInput, setShowProfileInput] = useState(false)
  const [formData, setFormData] = useState({
    name: name || '',
    displayEmail: displayEmail || '',
    bio: bio || '',
  })
  const [profileImage, setProfileImage] = useState(null)
  const [errors, setErrors] = useState({})
  const navigate = useNavigate()
  const classes = useClasses(styles)

  const toggleProfile = () => setShowProfileInput((s) => !s)

  const handleProfileFile = ([file]) => file && setProfileImage(file)

  const handleImageSubmit = (files) => {
    const file = files?.[0] || profileImage
    if (!file) return

    const fd = new FormData()
    fd.append('image', file, file.name)

    axios
      .post('/api/images', fd, { headers: { 'x-auth-token': token } })
      .then(({ data: { profilePic } }) => {
        setShowProfileInput(false)
        setProfileImage(null)
        updateState({ type: 'CHANGE_PROFILE_PIC', payload: { profilePic } })
      })
      .catch(({ response }) => toast.error(response?.data?.message || 'Image upload failed.'))
  }

  const handleChange = ({ target: { id, value } }) => {
    setFormData((f) => ({ ...f, [id]: value }))
    setErrors((current) => ({ ...current, [id]: undefined }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()

    const update = formData

    axios
      .put('/api/user/profiles', update, { headers: { 'x-auth-token': token } })
      .then(({ data: { user } }) => {
        updateState({ type: 'UPDATE_USER_INFO', payload: { update: user } })
        navigate(`/profile/${id}`)
        toast.success('Profile updated.')
      })
      .catch(({ response }) => {
        if (response?.status === 400 && response.data?.errors) {
          setErrors(response.data.errors)
          toast.error(response.data.message)
          return
        }
        toast.error(response?.data?.message || 'Unable to update profile.')
      })
  }

  return (
    user && (
      <Card className={classes.editProfile}>
        <Link to={`/profile/${id}`} aria-label="Close edit profile" className={classes.closeBtn}>
          <IconButton color="inherit">
            <Close />
          </IconButton>
        </Link>

        <Typography component="h1" className={classes.heading}>
          Edit Profile
        </Typography>
        <Typography className={classes.subtitle}>
          Update your profile information and picture.
        </Typography>

        <Grid container alignItems="center" justifyContent="center">
          <Grid item xs={12} sm={5} className={classes.section}>
            <Avatar
              alt="Your profile picture"
              onClick={toggleProfile}
              className={classes.profilePic}
              src={`/api/images/${profilePic}`}
            >
              {name?.[0]?.toUpperCase()}
            </Avatar>
            <ImageUpload
              props={{
                toggle: toggleProfile,
                show: showProfileInput,
                text: 'Choose a new profile picture',
                btnClass: classes.uploadBtn,
                handleFile: handleProfileFile,
                handleSubmit: handleImageSubmit,
                buttonText: 'Upload New Picture',
                handleDelete: () => setProfileImage(null),
              }}
            />
          </Grid>

          <Grid item xs={12} sm={7} className={classes.section}>
            <Grid container component="form" className={classes.form} onSubmit={handleSubmit}>
              <Grid item>
                <TextField
                  id="name"
                  label="Name"
                  value={formData.name}
                  error={Boolean(errors.name)}
                  helperText={errors.name}
                  onChange={handleChange}
                  fullWidth
                  variant="outlined"
                />
              </Grid>
              <Grid item>
                <TextField
                  id="displayEmail"
                  label="Display email"
                  value={formData.displayEmail}
                  error={Boolean(errors.displayEmail)}
                  helperText={errors.displayEmail}
                  onChange={handleChange}
                  fullWidth
                  variant="outlined"
                  type="email"
                />
              </Grid>
              <Grid item>
                <TextField
                  id="bio"
                  label="Bio"
                  value={formData.bio}
                  error={Boolean(errors.bio)}
                  helperText={errors.bio}
                  onChange={handleChange}
                  fullWidth
                  variant="outlined"
                  multiline
                  minRows={4}
                />
              </Grid>
              <Grid item>
                <Button className={classes.submitBtn} type="submit" variant="contained" fullWidth>
                  Save Changes
                </Button>
              </Grid>
            </Grid>
          </Grid>
        </Grid>
      </Card>
    )
  )
}

export default EditProfile
