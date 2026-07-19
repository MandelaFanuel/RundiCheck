from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0006_conversationmessage'),
    ]

    operations = [
        migrations.AlterField(
            model_name='pushsubscription',
            name='endpoint',
            field=models.URLField(max_length=1000, unique=True),
        ),
    ]
