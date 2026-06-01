import mongoose from 'mongoose';
mongoose.connect('mongodb://localhost:27017/classroom').then(async () => {
  const attendanceRows = await mongoose.connection.collection('attendance_records').aggregate([
      {
        $lookup: {
          from: 'attendance_sessions',
          localField: 'sessionId',
          foreignField: '_id',
          as: 'session',
        },
      },
      { $unwind: '$session' },
      {
        $match: {
          'session.classId': new mongoose.Types.ObjectId('69f7539cda86696097f1323d'),
        },
      },
      {
        $group: {
          _id: '$studentId',
          attendedLectures: { $sum: 1 },
        },
      },
    ]).toArray();
  console.log('Rows:', attendanceRows);
  process.exit(0);
});
