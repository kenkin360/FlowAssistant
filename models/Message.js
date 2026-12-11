var Message=Function.extend(Object, function () {
	var _=this(Message);
	Message=_[Message];

	function Message(id, sender, content, timestamp, parent) {
		_['base'].apply(this, arguments);
		this.Id=id??null;
		this.Sender=sender??null;
		this.Content=content??null;
		this.Timestamp=timestamp??null;
		this.Parent=parent??null;
	}

	_['public'].Id=null;
	_['public'].Sender=null;
	_['public'].Content=null;
	_['public'].Timestamp=null;
	_['public'].Parent=null;
});
