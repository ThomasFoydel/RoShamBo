import { Card, Typography } from '@mui/material'
import AppPagination from 'components/AppPagination/AppPagination'
import { Link } from 'react-router-dom'

const ProfileTopics = ({ posts, postsPages, postsPage, setPostsPage, id, classes }) => (
  <Card className={classes.topics}>
    <Typography variant="h5">Forum Topics</Typography>
    {posts.length === 0 && (
      <Typography>
        No forum topics yet.{' '}
        <Link to="/forum" className={classes.emptyTopicLink}>
          Visit the forum
        </Link>
      </Typography>
    )}
    {posts.map((post) => (
      <Card
        className={classes.topic}
        key={post._id}
        onClick={() => window.location.assign(`/forum/${post._id}`)}
      >
        <Typography variant="h6">
          <Link
            to={`/forum/${post._id}`}
            state={{ returnTo: `/profile/${id}` }}
            className={classes.topicLink}
          >
            {post.title}
          </Link>
        </Typography>
      </Card>
    ))}
    <AppPagination
      count={postsPages}
      page={postsPage}
      onChange={setPostsPage}
      className={classes.topicPagination}
    />
  </Card>
)

export default ProfileTopics
