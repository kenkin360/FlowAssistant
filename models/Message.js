var Message=Function.extend(Object, function () {
	var _=this(Message);
	Message=_[Message];

	function Message(id, sender, text, timestamp, attachment) {
		_['base'].apply(this, arguments);
		this.Id=id??null;
		this.Sender=sender??null;
		this.Text=text??null;
		this.Timestamp=timestamp??null;
		this.Attachment=attachment??null;
	}

	_['public'].toJSON=function () {
		return {id: this.Id, sender: this.Sender?.Name, text: this.Text, timestamp: this.Timestamp, attachment: this.Attachment};
	};

	_['public'].Id=null;
	_['public'].Sender=null;
	_['public'].Text=null;
	_['public'].Timestamp=null;
	_['public'].Attachment=null;
});
